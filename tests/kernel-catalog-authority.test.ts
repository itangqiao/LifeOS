import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash,randomUUID } from 'node:crypto';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { ManagedTools } from '../src/supervisor/managed-tools.ts';
import { managedReceiptKey } from '../src/supervisor/managed-registry.ts';
import { assertSupportedCatalog } from '../src/supervisor/catalog-write-plan.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';

const group=(id:string):PluginManifest=>({apiVersion:1,id,name:id,version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[]});
const pack=(manifest:PluginManifest)=>Buffer.from(JSON.stringify({format:1,manifest,files:[]}));
const tool:PluginManifest={...group('managed.fixture'),kind:'tool',entrypoints:{service:'dist/run'}};
const approval={pluginId:tool.id,version:tool.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1' as const};
async function seedManaged(root:string){
 await mkdir(root,{recursive:true});
 const record={schema:1,manifest:tool,approval,installationId:randomUUID(),approvalId:randomUUID(),stateVersion:randomUUID(),enabled:false,updatedAt:new Date().toISOString()};
 const path=join(root,managedReceiptKey(tool.id)+'.json');
 await writeFile(path,JSON.stringify(record));
 return {record,path};
}
async function seedLegacyStatic(root:string){
 const id=tool.id,key=createHash('sha256').update(id).digest('hex'),path=join(root,'installed',key);
 await mkdir(path,{recursive:true});
 await writeFile(join(path,'receipt.json'),JSON.stringify({manifest:group(id),installation:randomUUID(),desiredEnabled:false}));
}
test('paired static store preflights authoritative peer, preserves old token and blocks corrupt/stale peer',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-paired-')),root=join(home,'static'),peer=join(home,'managed'),s=new FilesystemSupervisor(root,peer);
 try{
  const {path}=await seedManaged(peer);
  await s.install(pack(group('demo.group')));
  const state=await s.status(),before=await readFile(path,'utf8');
  await mkdir(join(peer,'.lock'));
  await assert.rejects(s.setEnabled('demo.group',true,state.token),/managed catalog peer/);
  await rm(join(peer,'.lock'),{recursive:true});
  await s.setEnabled('demo.group',true,state.token);
  assert.equal(await readFile(path,'utf8'),before);
  const uninstall=await s.plan('demo.group');
  await writeFile(path,'invalid json');
  await assert.rejects(s.uninstall('demo.group',{token:uninstall.token,data:'keep'}));
  assert.equal((await s.list()).length,1);
  await writeFile(path,before);
  await s.uninstall('demo.group',{token:uninstall.token,data:'keep'});
  assert.deepEqual(await s.list(),[]);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('legacy cross-registry duplicate prevents both writes without deleting records',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-paired-')),root=join(home,'static'),peer=join(home,'managed');
 try{
  await seedLegacyStatic(root);
  const s=new FilesystemSupervisor(root,peer);
  const deps={coordinationRoot:root,approvals:{withApproved:async()=>{throw Error('unexpected approval');},withRevokedOrMissing:async()=>{throw Error('unexpected approval');}},preflight:async()=>{throw Error('unexpected docker');},run:async()=>{throw Error('unexpected run');},assertNoUnresolved:async()=>{}};
  const m=new ManagedTools(peer,deps);
  await assert.rejects(m.install(tool,approval),/existing static plugin ID conflicts/);
  const {record,path}=await seedManaged(peer);
  const before=await readFile(path,'utf8'),state=await s.status();
  await assert.rejects(s.setEnabled(tool.id,true,state.token),/duplicate plugin ID/);
  await assert.rejects(m.setEnabled(tool.id,true,record.stateVersion),/duplicate plugin ID/);
  await assert.rejects(m.uninstall(tool.id,record.stateVersion),/duplicate plugin ID/);
  assert.equal(await readFile(path,'utf8'),before);
  assert.equal((await s.status()).token,state.token);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('only static-parent managed leaves are supported',()=>{
 const p=group('demo.group'),child={...tool,parent:p.id};
 const a={manifest:p,source:'static' as const,revision:'a',desiredEnabled:true},b={manifest:child,source:'managed' as const,revision:'b',desiredEnabled:false};
 assert.doesNotThrow(()=>assertSupportedCatalog([a,b]));
 assert.throws(()=>assertSupportedCatalog([{...a,manifest:{...p,dependencies:[{id:tool.id,version:tool.version}]}},{...b,manifest:tool}]),/cross-registry dependencies/);
 assert.throws(()=>assertSupportedCatalog([a,{...b,manifest:{...tool,dependencies:[{id:p.id,version:p.version}]}}]),/managed profile/);
 assert.throws(()=>assertSupportedCatalog([a,b,{...b,manifest:{...tool,id:'managed.second',parent:child.id}}]),/managed profile/);
});
