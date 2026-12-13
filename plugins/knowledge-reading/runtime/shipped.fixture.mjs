// Copied to an isolated host-only deployment by bundle.test.mjs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {FilesystemSupervisor,ReadingRuntimeUnavailable} from './src/supervisor/filesystem.ts';
import {builtinPipe,probeBuiltin} from './src/supervisor/builtin-pipe.mjs';

import {applyBuiltin,previewBuiltin} from './src/supervisor/builtin-catalog.ts';

const mode=process.argv[2],id=builtinPipe.id;
const home=resolve('store'),store=new FilesystemSupervisor(home);
const key=createHash('sha256').update(id).digest('hex');
const runtime=resolve(home,'installed',key,'runtime');
const entries=await readdir('.');
assert(!entries.includes('plugins')&&!entries.includes('node_modules'));
const pin='22d3e68634fbbed340bef37415285bd46955907c95a93e25f177b242b8a598f6';
if(mode==='reject'){
 const empty=new FilesystemSupervisor(resolve('empty'));
 await assert.rejects(previewBuiltin(empty,'knowledge-reading'),ReadingRuntimeUnavailable);
 await assert.rejects(applyBuiltin(empty,'builtin-install',{id,token:(await empty.status()).token,sha256:pin}),ReadingRuntimeUnavailable);
 assert.equal((await empty.status()).plugins.length,0);
}else{
 if(mode==='install'){
  const {token,sha256}=await previewBuiltin(store,'knowledge-reading');
  assert.equal(sha256,pin);
  await applyBuiltin(store,'builtin-install',{id,token,sha256});
  await assert.rejects(store.withReadingNotes(async()=>{}),/inactive/);
  await store.setEnabled(id,true,(await store.status()).token);
  const original=await store.withReadingNotes(async(dir,revision,open)=>{
   await open(revision);
   await writeFile(resolve(dir,'synthetic.txt'),'retained');
   return revision.split(':')[0];
  });
  const owner=resolve(home,'business',key,'owner.json');
  const before=await readFile(owner);
  const installation=resolve(home,'installed',key);
  assert.ok((await stat(resolve(installation,'ui','ui.js'))).isFile());
  await store.uninstall(id,{data:'keep',token:(await store.plan(id)).token});
  await assert.rejects(stat(installation),{code:'ENOENT'});
  assert.deepEqual(await readFile(owner),before);
  const fresh=await previewBuiltin(store,'knowledge-reading');
  assert.equal(fresh.sha256,pin);
  await applyBuiltin(store,'builtin-install',{id,token:fresh.token,sha256:pin});
  await store.setEnabled(id,true,(await store.status()).token);
  assert.notEqual(await store.withReadingNotes(async(_,revision)=>revision.split(':')[0]),original);
  assert.deepEqual(await readFile(owner),before);
  assert.ok((await stat(resolve(installation,'ui','ui.js'))).isFile());
 }else assert.equal(mode,'existing');
 await store.withReadingNotes(async(dir,revision,open)=>{
  await open(revision);
  assert.equal(await readFile(resolve(dir,'synthetic.txt'),'utf8'),'retained');
 });
 const probe=await probeBuiltin(builtinPipe,runtime);
 assert.equal(probe.id,id);
 assert.notEqual(probe.pid,process.pid);
}
