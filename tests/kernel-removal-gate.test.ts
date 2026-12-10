import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,symlink,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {ManagedTools} from '../src/supervisor/managed-tools.ts';
import {RuntimeApprovals} from '../src/supervisor/runtime-approvals.ts';
import {prepareRemovalJournal,reconcileRemovalJournal} from '../src/supervisor/catalog-removal-journal.ts';
import {CATALOG_REMOVAL_DIR} from '../src/supervisor/catalog-removal-store.ts';
import {withCatalogWriteLock,withCatalogRemovalJournal,CATALOG_WRITE_LOCK_NAME} from '../src/supervisor/catalog-write-lock.ts';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
const parent:PluginManifest={apiVersion:1,id:'demo.parent',name:'Parent',version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[]};
const child:PluginManifest={...parent,id:'managed.child',name:'Child',kind:'tool',parent:parent.id,entrypoints:{service:'dist/run'}};
const pack=(manifest:PluginManifest)=>Buffer.from(JSON.stringify({format:1,manifest,files:[]}));
const approval={pluginId:child.id,version:child.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
test('published removal journal blocks paired registry mutations and survives lock release',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-removal-gate-')),root=join(home,'static'),peer=join(home,'managed');
 const s=new FilesystemSupervisor(root,peer,join(home,'runs')),approvals=new RuntimeApprovals(join(home,'approval'));
 const m=new ManagedTools(peer,{coordinationRoot:root,approvals,preflight:async()=> 'fixture',run:async()=>{throw Error('unexpected execution');},assertNoUnresolved:async()=>{}});
 try{
  await s.install(pack(parent));await approvals.approve(child,approval);
  const installed=await m.install(child,approval),initial=await s.status();
  const records=[...await s.catalogWriteRecords(),{manifest:installed.manifest,source:'managed' as const,revision:installed.installationId+':'+installed.stateVersion,desiredEnabled:false}];
  const {journal}=prepareRemovalJournal(records,parent.id);
  await withCatalogRemovalJournal(root,async store=>{
   await store.begin(journal);
   await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail('nested writer')),/catalog write coordination/);
  });
  const blocked=/catalog removal journal requires recovery/;
  await assert.rejects(s.install(pack({...parent,id:'demo.other'})),blocked);
  await assert.rejects(s.setEnabled(parent.id,true,initial.token),blocked);
  await assert.rejects(s.plan(parent.id),blocked);
  await assert.rejects(m.setEnabled(child.id,true,installed.stateVersion),blocked);
  await assert.rejects(m.run(child.id),blocked);
  await assert.rejects(m.uninstall(child.id,installed.stateVersion),blocked);
  await assert.rejects(m.finishDrain(child.id,installed.stateVersion),blocked);
  assert.equal((await s.status()).token,initial.token);
  assert.equal((await m.list())[0].stateVersion,installed.stateVersion);
  await assert.rejects(lstat(join(root,CATALOG_WRITE_LOCK_NAME)),{code:'ENOENT'});
  await withCatalogRemovalJournal(root,async store=>{assert.deepEqual(await store.current(),journal);await assert.rejects(store.clearCompleted(journal.planHash),/incomplete/);});
 }finally{await rm(home,{recursive:true,force:true});}
});
test('ordinary gate rejects stale journal artifacts and releases only its own outer lock',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-removal-gate-')),root=join(home,'static'),journalRoot=join(root,CATALOG_REMOVAL_DIR);
 try{
  assert.equal(await withCatalogWriteLock(root,async()=>42),42);
  await mkdir(journalRoot);
  assert.equal(await withCatalogWriteLock(root,async()=>42),42);
  await mkdir(join(journalRoot,'.lock'));
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail()),/removal journal/);
  await assert.rejects(lstat(join(root,CATALOG_WRITE_LOCK_NAME)),{code:'ENOENT'});
  await rm(join(journalRoot,'.lock'),{recursive:true});
  await writeFile(join(journalRoot,'removal.json'),'corrupt');
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail()),/removal journal/);
  await rm(join(journalRoot,'removal.json'));
  const records=[{manifest:parent,source:'static' as const,revision:'fixture',desiredEnabled:false}];
  const {journal}=prepareRemovalJournal(records,parent.id);
  // Isolated recovery fixture simulates one committed step; no production removal here.
  await withCatalogRemovalJournal(root,async store=>{await store.begin(journal);await store.checkpoint(reconcileRemovalJournal(journal,[]).journal,0);});
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail()),/removal journal/);
  await withCatalogRemovalJournal(root,store=>store.clearCompleted(journal.planHash));
  assert.equal(await withCatalogWriteLock(root,async()=>42),42);
  await rm(journalRoot,{recursive:true});await symlink(home,journalRoot,'dir');
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail()),/unsafe removal journal directory/);
 }finally{await rm(home,{recursive:true,force:true});}
});
