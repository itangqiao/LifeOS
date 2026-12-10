import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,mkdir,lstat,rmdir,symlink,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { localManagedTools } from '../src/supervisor/managed-tools.ts';
import { CATALOG_WRITE_LOCK_NAME,withCatalogWriteLock } from '../src/supervisor/catalog-write-lock.ts';

const native={apiVersion:1,id:'demo.locked',name:'Lock fixture',version:'1.0.0',kind:'native',entrypoints:{ui:'dist/index.html'},dependencies:[],capabilities:[],resources:[]};
function pack(html:string){
 const bytes=Buffer.from(html);
 return Buffer.from(JSON.stringify({format:1,manifest:native,files:[{path:'dist/index.html',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),content:bytes.toString('base64')}]}));
}

test('outer catalog lock is exclusive, releases on failure, and preserves pre-existing lock',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-coordinator-')),root=join(home,'static'),lock=join(root,CATALOG_WRITE_LOCK_NAME);
 try{
  await withCatalogWriteLock(root,async()=>{
   assert.ok((await lstat(lock)).isDirectory());
   await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail('second writer entered')),/catalog write coordination/);
  });
  await assert.rejects(lstat(lock),{code:'ENOENT'});
  await assert.rejects(withCatalogWriteLock(root,async()=>{throw Error('injected failure');}),/injected failure/);
  assert.equal(await withCatalogWriteLock(root,async()=>42),42);
  await mkdir(lock);
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail('stale writer entered')),/catalog write coordination/);
  assert.ok((await lstat(lock)).isDirectory());
  await rmdir(lock);
  await writeFile(lock,'foreign file');
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail('unsafe writer entered')),/catalog write coordination/);
  assert.ok((await lstat(lock)).isFile());
 }finally{await rm(home,{recursive:true,force:true});}
});

test('catalog coordination rejects a symbolic root',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-coordinator-'));
 try{
  await mkdir(join(home,'real'));
  await symlink(join(home,'real'),join(home,'alias'),'dir');
  await assert.rejects(withCatalogWriteLock(join(home,'alias'),async()=>assert.fail('unsafe root entered')),/unsafe catalog coordination root/);
 }finally{await rm(home,{recursive:true,force:true});}
});

test('all static mutation paths share catalog gate; read and existing token semantics remain',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-coordinator-')),root=join(home,'static'),manager=new FilesystemSupervisor(root),other=new FilesystemSupervisor(root);
 try{
  await withCatalogWriteLock(root,async()=>{
   await assert.rejects(manager.install(pack('old')),/catalog write coordination/);
   assert.deepEqual(await manager.list(),[]);
  });
  await manager.install(pack('old'));
  const initial=await manager.status();
  await withCatalogWriteLock(root,async()=>{
   await assert.rejects(other.setEnabled(native.id,true,initial.token),/catalog write coordination/);
   assert.equal((await other.status()).token,initial.token);
  });
  await manager.setEnabled(native.id,true,initial.token);
  const refresh=await manager.staticRefreshPlan(native.id),uninstall=await manager.plan(native.id);
  await withCatalogWriteLock(root,async()=>{
   await assert.rejects(other.refreshStaticPage(pack('new'),refresh),/catalog write coordination/);
   await assert.rejects(other.uninstall(native.id,{token:uninstall.token,data:'keep'}),/catalog write coordination/);
   assert.equal((await manager.preview(native.id)).html,'old');
  });
  await manager.refreshStaticPage(pack('new'),refresh);
  assert.equal((await manager.preview(native.id)).html,'new');
  await manager.uninstall(native.id,{token:uninstall.token,data:'keep'});
  assert.deepEqual(await manager.list(),[]);
 }finally{await rm(home,{recursive:true,force:true});}
});

test('local managed CLI factory joins same static gate before touching its registry',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-coordinator-')),root=join(home,'static'),managed=join(home,'managed');
 const before={static:process.env.LIFEOS_PLUGIN_HOME,managed:process.env.LIFEOS_MANAGED_HOME};
 process.env.LIFEOS_PLUGIN_HOME=root;process.env.LIFEOS_MANAGED_HOME=managed;
 try{
  const tools=localManagedTools(),id='managed.fixture';
  const manifest={...native,id,kind:'tool',entrypoints:{service:'dist/run'}};
  const approval={pluginId:id,version:manifest.version,image:'docker.io/library/hello-world@sha256:'+'a'.repeat(64),profile:'offline-tool-v1'};
  await withCatalogWriteLock(root,async()=>{
   await assert.rejects(tools.install(manifest,approval),/catalog write coordination/);
   await assert.rejects(tools.setEnabled(id,true,'token'),/catalog write coordination/);
   await assert.rejects(tools.run(id),/catalog write coordination/);
   await assert.rejects(tools.uninstall(id,'token'),/catalog write coordination/);
   await assert.rejects(lstat(managed),{code:'ENOENT'});
  });
  await assert.rejects(tools.run(id),/not installed/);
  assert.deepEqual(await tools.list(),[]);
 }finally{
  if(before.static===undefined)delete process.env.LIFEOS_PLUGIN_HOME;else process.env.LIFEOS_PLUGIN_HOME=before.static;
  if(before.managed===undefined)delete process.env.LIFEOS_MANAGED_HOME;else process.env.LIFEOS_MANAGED_HOME=before.managed;
  await rm(home,{recursive:true,force:true});
 }
});
