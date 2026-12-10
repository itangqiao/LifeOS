import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp,lstat,rm,rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CATALOG_WRITE_LOCK_NAME,withCatalogWriteLock } from '../src/supervisor/catalog-write-lock.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';

const moduleURL=new URL('../src/supervisor/catalog-write-lock.ts',import.meta.url).href;
const program=`
import { withCatalogWriteLock } from ${JSON.stringify(moduleURL)};
await withCatalogWriteLock(process.argv[1],async()=>{
 process.stdout.write('LOCKED\\n');
 process.stdin.resume();
 await new Promise(resolve=>process.stdin.once('end',resolve));
});
`;
function holder(root:string){
 const child=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',program,root],{stdio:['pipe','pipe','pipe']});
 let stderr='',stdout='';
 child.stderr.on('data',b=>{stderr+=String(b);});
 const closed=new Promise<{code:number|null;signal:NodeJS.Signals|null}>((resolve,reject)=>{
  child.once('error',reject);child.once('close',(code,signal)=>resolve({code,signal}));
 });
 const ready=new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('lock holder did not become ready: '+stderr)),8000);
  child.stdout.on('data',b=>{stdout+=String(b);if(stdout.includes('LOCKED\n')){clearTimeout(timer);resolve();}});
  void closed.then(()=>{clearTimeout(timer);reject(Error('lock holder exited: '+stderr));},e=>{clearTimeout(timer);reject(e);});
 });
 return {child,closed,ready};
}
const fixture=Buffer.from(JSON.stringify({format:1,manifest:{apiVersion:1,id:'demo.process',name:'Process fixture',version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[]},files:[]}));

test('real child process lock excludes independent writer; crash remains fail-closed until verified cleanup',{timeout:25000},async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-process-lock-')),root=join(home,'static'),lock=join(root,CATALOG_WRITE_LOCK_NAME);
 const manager=new FilesystemSupervisor(root,join(home,'managed'));
 let active:ReturnType<typeof holder>|undefined;
 try{
  active=holder(root);await active.ready;
  await assert.rejects(manager.install(fixture),/catalog write coordination/);
  await assert.rejects(withCatalogWriteLock(root,async()=>assert.fail('second writer entered')),/catalog write coordination/);
  active.child.stdin!.end();assert.deepEqual(await active.closed,{code:0,signal:null});active=undefined;
  await assert.rejects(lstat(lock),{code:'ENOENT'});
  await manager.install(fixture);
  active=holder(root);await active.ready;
  active.child.kill('SIGKILL');const exit=await active.closed;active=undefined;
  assert.equal(exit.signal,'SIGKILL');
  assert.ok((await lstat(lock)).isDirectory());
  const state=await manager.status();
  await assert.rejects(manager.setEnabled('demo.process',true,state.token),/catalog write coordination/);
  // Isolated fixture knows the only owner exited. Production must also verify
  // other registry locks, transactions, receipts and actual runtime cleanup.
  await rmdir(lock);
  assert.equal((await manager.setEnabled('demo.process',true,state.token)).statuses[0].effective,true);
 }finally{
  if(active){active.child.kill('SIGKILL');await active.closed.catch(()=>{});}
  await rm(home,{recursive:true,force:true});
 }
});
