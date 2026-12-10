import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,rm,readFile,writeFile,rmdir,lstat,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {ManagedTools} from '../src/supervisor/managed-tools.ts';
import {RuntimeApprovals} from '../src/supervisor/runtime-approvals.ts';
import {CatalogRemovalCoordinator} from '../src/supervisor/catalog-removal-coordinator.ts';
import {CATALOG_WRITE_LOCK_NAME} from '../src/supervisor/catalog-write-lock.ts';
const p:PluginManifest={apiVersion:1,id:'demo.parent',name:'Parent',version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[{kind:'file',key:'notes',retention:'business'}]};
const c:PluginManifest={...p,id:'managed.child',name:'Child',parent:p.id,kind:'tool',entrypoints:{service:'dist/run'},resources:[]};
const approval={pluginId:c.id,version:c.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
const pack=(manifest:PluginManifest)=>Buffer.from(JSON.stringify({format:1,manifest,files:[]}));
const cli=fileURLToPath(new URL('../scripts/plugin-catalog-removal.ts',import.meta.url));
const moduleURL=new URL('../src/supervisor/catalog-removal-coordinator.ts',import.meta.url).href;
const worker=`
import {CatalogRemovalCoordinator} from ${JSON.stringify(moduleURL)};
const [raw,token,phase]=process.argv.slice(1);
const coordinator=new CatalogRemovalCoordinator(JSON.parse(raw),async (current,id)=>{
 if(current===phase&&id==='managed.child'){
  process.stdout.write('INTERRUPT\\n');
  process.stdin.resume();
  await new Promise(resolve=>process.stdin.once('end',resolve));
 }
});
await coordinator.start('demo.parent',token,'demo.parent');
`;
function invoke(env:NodeJS.ProcessEnv,...args:string[]){
 return JSON.parse(execFileSync(process.execPath,['--experimental-strip-types',cli,...args],{env,encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe']}));
}
async function fixture(home:string){
 const roots={static:join(home,'static'),managed:join(home,'managed'),runtime:join(home,'runs'),approval:join(home,'approvals')};
 const env={...process.env,LIFEOS_PLUGIN_HOME:roots.static,LIFEOS_MANAGED_HOME:roots.managed,LIFEOS_RUNTIME_HOME:roots.runtime,LIFEOS_APPROVAL_HOME:roots.approval};
 const s=new FilesystemSupervisor(roots.static,roots.managed,roots.runtime),a=new RuntimeApprovals(roots.approval);
 const m=new ManagedTools(roots.managed,{coordinationRoot:roots.static,approvals:a,preflight:async()=> 'fixture',run:async()=>{throw Error('unexpected run');},assertNoUnresolved:async()=>{}});
 await s.install(pack(p));await a.approve(c,approval);await m.install(c,approval);await a.revoke(c.id);
 const note=join(roots.static,'business',createHash('sha256').update(p.id).digest('hex'),'notes','keep.txt');
 await writeFile(note,'retain');
 return {roots,env,s,m,note,coordinator:new CatalogRemovalCoordinator(roots)};
}
function interrupt(roots:object,token:string,phase:string){
 const child=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',worker,JSON.stringify(roots),token,phase],{stdio:['pipe','pipe','pipe']});
 let stderr='',stdout='';
 child.stderr.on('data',b=>{stderr+=String(b);});
 const closed=new Promise<{code:number|null;signal:NodeJS.Signals|null}>((resolve,reject)=>{
  child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));
 });
 const ready=new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('worker not ready: '+stderr)),10000);
  child.stdout.on('data',b=>{stdout+=String(b);if(stdout.includes('INTERRUPT\n')){clearTimeout(timer);resolve();}});
  void closed.then(()=>{clearTimeout(timer);reject(Error('worker exited: '+stderr));},e=>{clearTimeout(timer);reject(e);});
 });
 return {child,closed,ready};
}
for(const phase of ['removed','checkpointed'] as const){
 test('SIGKILL after '+phase+' leaves recoverable joint removal barrier',{timeout:30000},async()=>{
  const home=await mkdtemp(join(tmpdir(),'lifeos-removal-process-'));
  let active:ReturnType<typeof interrupt>|undefined;
  try{
   const f=await fixture(home);
   const plan=invoke(f.env,'preview',p.id);
   assert.deepEqual(plan.affected,[c.id,p.id]);
   active=interrupt(f.roots,plan.token,phase);await active.ready;
   const live=invoke(f.env,'status');
   assert.equal(live.state,'pending');assert.equal(live.outerLocked,true);
   assert.equal(live.checkpointed,phase==='removed'?0:1);
   assert.deepEqual(await f.m.list(),[]);
   await assert.rejects(f.s.install(pack({...p,id:'demo.other'})),/catalog write coordination/);
   active.child.kill('SIGKILL');assert.equal((await active.closed).signal,'SIGKILL');active=undefined;
   const stale=invoke(f.env,'status');assert.equal(stale.outerLocked,true);assert.equal(stale.planHash,live.planHash);
   assert.throws(()=>invoke(f.env,'resume',stale.planHash,'--confirm-local-resume'),/catalog write coordination/);
   // Isolated fixture knows the only writer was killed at a point with all
   // inner locks released. Never infer stale lock ownership from age.
   for(const lock of [join(f.roots.static,'.lock'),join(f.roots.managed,'.lock'),join(f.roots.runtime,'.lock'),join(f.roots.approval,'.lock'),join(f.roots.static,'.catalog-removal','.lock')])await assert.rejects(lstat(lock),{code:'ENOENT'});
   await rmdir(join(f.roots.static,CATALOG_WRITE_LOCK_NAME));
   await assert.rejects(f.s.install(pack({...p,id:'demo.other'})),/removal journal/);
   const wrong=join(home,'wrong-managed');await mkdir(wrong);
   assert.throws(()=>invoke({...f.env,LIFEOS_MANAGED_HOME:wrong},'resume',stale.planHash,'--confirm-local-resume'),/root binding mismatch/);
   assert.equal((await f.s.list()).length,1);
   assert.throws(()=>invoke(f.env,'resume',stale.planHash),/Usage/);
   const result=invoke(f.env,'resume',stale.planHash,'--confirm-local-resume');
   assert.deepEqual(result.removed,[c.id,p.id]);assert.equal(await readFile(f.note,'utf8'),'retain');
   assert.deepEqual(await f.s.list(),[]);assert.equal(invoke(f.env,'status').state,'idle');
   assert.throws(()=>invoke(f.env,'resume',stale.planHash,'--confirm-local-resume'),/matching removal journal/);
  }finally{if(active){active.child.kill('SIGKILL');await active.closed.catch(()=>{});}await rm(home,{recursive:true,force:true});}
 });
}
test('CLI requires exact target and keep-data confirmation and preserves data',{timeout:30000},async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-removal-cli-'));
 try{
  const f=await fixture(home),plan=invoke(f.env,'preview',p.id);
  assert.throws(()=>invoke(f.env,'start',p.id,plan.token,'--keep-data','--confirm-target','wrong'),/Usage/);
  assert.throws(()=>invoke(f.env,'start',p.id,plan.token,'--purge','--confirm-target',p.id),/Usage/);
  assert.equal((await f.s.list()).length,1);
  const result=invoke(f.env,'start',p.id,plan.token,'--keep-data','--confirm-target',p.id);
  assert.deepEqual(result.removed,[c.id,p.id]);assert.equal(await readFile(f.note,'utf8'),'retain');
 }finally{await rm(home,{recursive:true,force:true});}
});
