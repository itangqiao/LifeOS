import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile,rename,lstat,mkdir,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {ManagedTools} from '../src/supervisor/managed-tools.ts';
import {RuntimeApprovals} from '../src/supervisor/runtime-approvals.ts';
import {RunReceipts,assertNoUnresolvedRuns} from '../src/supervisor/run-receipts.ts';
import {CatalogRemovalCoordinator} from '../src/supervisor/catalog-removal-coordinator.ts';
import {captureRemovalRootBinding} from '../src/supervisor/catalog-removal-roots.ts';
import {prepareRemovalJournal} from '../src/supervisor/catalog-removal-journal.ts';
import {readManagedCatalogPeer} from '../src/supervisor/managed-registry.ts';
import {withCatalogRemovalJournal} from '../src/supervisor/catalog-write-lock.ts';
const p:PluginManifest={apiVersion:1,id:'demo.parent',name:'Parent',version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[{kind:'file',key:'notes',retention:'business'}]};
const c:PluginManifest={...p,id:'managed.child',name:'Child',parent:p.id,kind:'tool',entrypoints:{service:'dist/run'},resources:[]};
const approval={pluginId:c.id,version:c.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
const pack=(manifest:PluginManifest)=>Buffer.from(JSON.stringify({format:1,manifest,files:[]}));
async function fixture(home:string){
 const roots={static:join(home,'static'),managed:join(home,'managed'),runtime:join(home,'runtime'),approval:join(home,'approval')};
 const s=new FilesystemSupervisor(roots.static,roots.managed,roots.runtime),a=new RuntimeApprovals(roots.approval),runs=new RunReceipts(roots.runtime);
 const m=new ManagedTools(roots.managed,{coordinationRoot:roots.static,approvals:a,preflight:async()=> 'fixture',run:async()=>{throw Error('unexpected run');},assertNoUnresolved:id=>runs.locked(async root=>assertNoUnresolvedRuns(await runs.list(root),id))});
 await s.install(pack(p));await a.approve(c,approval);await m.install(c,approval);
 const business=join(roots.static,'business',createHash('sha256').update(p.id).digest('hex'));
 const note=join(business,'notes','fixture.txt');await writeFile(note,'preserve me');
 return {roots,s,a,runs,m,business,note,coordinator:new CatalogRemovalCoordinator(roots)};
}
test('actual mixed removal retains business and approval audit, rejects stale plan and active approval',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-joint-removal-'));
 try{
  const f=await fixture(home),plan=await f.coordinator.preview(p.id);
  await assert.rejects(f.coordinator.start(p.id,'stale',p.id),/stale joint/);
  await assert.rejects(f.coordinator.start(p.id,plan.token,'wrong'),/confirm exact/);
  await assert.rejects(f.coordinator.start(p.id,plan.token,p.id),/approval/);
  await f.a.revoke(c.id);
  const runId=randomUUID(),name='lifeos-offline-'+createHash('sha256').update(c.id).digest('hex').slice(0,32)+'-'+runId.slice(0,12);
  await f.runs.locked(root=>f.runs.journal(root,'fixture-daemon').begin({runId,pluginId:c.id,version:c.version,image:approval.image,name}));
  await assert.rejects(f.coordinator.start(p.id,plan.token,p.id),/unresolved run receipt/);
  await f.runs.locked(root=>f.runs.journal(root,'fixture-daemon').finish(runId,'cleaned',0));
  const owner=join(f.business,'owner.json'),before=await readFile(owner,'utf8');
  await writeFile(owner,'{"signature":"wrong"}');
  await assert.rejects(f.coordinator.start(p.id,plan.token,p.id),/ownership mismatch/);
  assert.equal((await f.m.list()).length,1);
  await writeFile(owner,before);
  await rename(join(f.business,'notes'),join(f.business,'saved'));
  await assert.rejects(f.coordinator.start(p.id,plan.token,p.id),/ENOENT/);
  await rename(join(f.business,'saved'),join(f.business,'notes'));
  const done=await f.coordinator.start(p.id,plan.token,p.id);
  assert.deepEqual(done.removed,[c.id,p.id]);assert.equal(done.data,'keep');
  assert.equal(await readFile(f.note,'utf8'),'preserve me');
  assert.equal((await f.a.list())[0].state,'revoked');assert.equal((await f.runs.readCurrent(runId)).state,'cleaned');
  assert.deepEqual(await f.s.list(),[]);assert.deepEqual(await f.m.list(),[]);
  await f.s.install(pack(p));assert.equal(await readFile(f.note,'utf8'),'preserve me');
 }finally{await rm(home,{recursive:true,force:true});}
});
test('restart resumes after real child deletion before checkpoint; wrong scope and stale plan fail closed',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-joint-removal-'));
 try{
  const f=await fixture(home);await f.a.revoke(c.id);
  const records=[...await f.s.catalogWriteRecords(),...await readManagedCatalogPeer(f.roots.managed)];
  const {journal}=prepareRemovalJournal(records,p.id,await captureRemovalRootBinding(f.roots,true));
  let expired:object={};
  await withCatalogRemovalJournal(f.roots.static,async(store,scope)=>{
   expired=scope;await store.begin(journal);
   await assert.rejects(f.s.removeJournalStep(scope,journal.planHash,p.id),/exact step/);
   await f.m.removeJournalStep(scope,journal.planHash,c.id);
   // Simulate process interruption immediately before durable checkpoint.
  });
  assert.deepEqual(await f.m.list(),[]);
  await assert.rejects(f.s.removeJournalStep(expired,journal.planHash,p.id),/coordination scope/);
  await assert.rejects(f.s.install(pack({...p,id:'demo.other'})),/removal journal/);
  const restarted=new CatalogRemovalCoordinator(f.roots);
  await assert.rejects(restarted.resume('wrong'),/matching removal journal/);
  const done=await restarted.resume(journal.planHash);assert.deepEqual(done.removed,[c.id,p.id]);
  assert.equal(await readFile(f.note,'utf8'),'preserve me');assert.deepEqual(await f.s.list(),[]);
  await assert.rejects(lstat(join(f.roots.static,'.catalog-removal','removal.json')),{code:'ENOENT'});
 }finally{await rm(home,{recursive:true,force:true});}
});

test('legacy, changed and overlapping physical roots fail closed before inferring deletion',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-root-binding-'));
 try{
  const f=await fixture(home);await f.a.revoke(c.id);
  const plan=await f.coordinator.preview(p.id);
  const records=[...await f.s.catalogWriteRecords(),...await readManagedCatalogPeer(f.roots.managed)];
  const legacy=prepareRemovalJournal(records,p.id).journal;
  // Old schema remains readable for inspection, never executable.
  await withCatalogRemovalJournal(f.roots.static,store=>store.begin(legacy));
  await assert.rejects(f.coordinator.resume(legacy.planHash),/legacy removal journal lacks root binding/);
  assert.equal((await f.m.list()).length,1);
  // Isolated fixture removes the test-only legacy journal before exercising v2.
  await rm(join(f.roots.static,'.catalog-removal','removal.json'));
  const binding=await captureRemovalRootBinding(f.roots),journal=prepareRemovalJournal(records,p.id,binding).journal;
  await withCatalogRemovalJournal(f.roots.static,store=>store.begin(journal));
  for(const key of ['managed','approval','runtime'] as const){
   const wrong=join(home,'wrong-'+key);await mkdir(wrong);
   await assert.rejects(new CatalogRemovalCoordinator({...f.roots,[key]:wrong}).resume(journal.planHash),/root binding mismatch/);
   assert.equal((await f.m.list()).length,1);
  }
  const alias=join(home,'alias');await symlink(f.roots.managed,alias,'dir');
  await assert.rejects(new CatalogRemovalCoordinator({...f.roots,managed:alias}).resume(journal.planHash),/unsafe removal registry root/);
  assert.throws(()=>new CatalogRemovalCoordinator({...f.roots,managed:join(f.roots.static,'nested')}),/non-overlapping/);
  const saved=f.roots.runtime+'-saved';await rename(f.roots.runtime,saved);await mkdir(f.roots.runtime);
  await assert.rejects(f.coordinator.resume(journal.planHash),/root binding mismatch/);
  await rm(f.roots.runtime,{recursive:true});await rename(saved,f.roots.runtime);
  await assert.rejects(f.coordinator.start(p.id,plan.token,p.id),/existing removal journal/);
  const done=await f.coordinator.resume(journal.planHash);
  assert.deepEqual(done.removed,[c.id,p.id]);assert.equal(await readFile(f.note,'utf8'),'preserve me');
 }finally{await rm(home,{recursive:true,force:true});}
});
