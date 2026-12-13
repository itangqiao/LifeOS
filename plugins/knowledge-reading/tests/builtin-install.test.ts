import '../runtime/prepare.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packDirectory} from '../../../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor,ReadingRuntimeUnavailable,ReadingLifecycleConflict} from '../../../src/supervisor/filesystem.ts';
import {builtinPipe} from '../../../src/supervisor/builtin-pipe.mjs';

const id='knowledge.reading';
async function setup(t:import('node:test').TestContext){
  const root=await mkdtemp(join(tmpdir(),'reading-install-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store=new FilesystemSupervisor(root);
  const runtime=join(root,'installed',createHash('sha256').update(id).digest('hex'),'runtime');
  const enable=async (enabled=true)=>store.setEnabled(id,enabled,(await store.status()).token);
  const keep=async()=>store.uninstall(id,{data:'keep',token:(await store.plan(id)).token});
  const install=async()=>{
    const {token,sha256}=await store.readingBuiltinDetails();
    return store.installBuiltinReading(token,sha256);
  };
  const open=()=>store.withReadingNotes(async(_,r,issue)=>issue(r));
  return {store,root,runtime,enable,keep,install,open};
}

test('exact marker upload remains static; only a fresh pinned builtin may issue a runtime',async t=>{
  const {store,root,runtime,enable,keep,install,open}=await setup(t);
  const preview=await store.readingBuiltinDetails();
  await assert.rejects(store.installBuiltinReading(preview.token,'0'.repeat(64)),/stale activation/);
  const bytes=Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package')));
  await store.install(bytes,preview.token);
  await enable();
  await assert.rejects(store.installBuiltinReading(preview.token,preview.sha256),/stale activation/);
  await assert.rejects(stat(runtime),{code:'ENOENT'});
  await assert.rejects(open(),ReadingRuntimeUnavailable);
  await store.withReadingNotes(async dir=>writeFile(join(dir,'retain.txt'),'persist'));
  await keep();
  assert.equal((await install()).restoredData,true);
  await assert.rejects(open(),/inactive/);
  await enable();
  const first=await store.withReadingNotes(async(dir,revision,issue)=>{
    assert.equal(await readFile(join(dir,'retain.txt'),'utf8'),'persist');
    await assert.rejects(issue('stale'),ReadingRuntimeUnavailable);
    await issue(revision);
    return {revision,issue};
  });
  await assert.rejects(first.issue(first.revision),ReadingRuntimeUnavailable);
  const registration=JSON.parse(await readFile(join(runtime,'registration.json'),'utf8'));
  assert.deepEqual(registration,{...builtinPipe,installation:first.revision.split(':')[0]});
  assert.equal((await stat(join(runtime,'dist'))).mode&0o077,0);
  assert.deepEqual(await readdir(join(root,'transactions')),[]);
  await keep();
  await assert.rejects(stat(runtime),{code:'ENOENT'});
  await install();await enable();
  await store.withReadingNotes(async(dir,revision,issue)=>{
    assert.notEqual(revision.split(':')[0],registration.installation);
    assert.equal(await readFile(join(dir,'retain.txt'),'utf8'),'persist');
    await assert.rejects(issue(first.revision),ReadingRuntimeUnavailable);
    await issue(revision);
  });
});

test('worker barrier blocks disable/removal and modified installed files fail closed',async t=>{
  const {runtime,enable,keep,install,open}=await setup(t);
  await install();await enable();
  const active=join(runtime,'active.json');
  await writeFile(active,'pending',{flag:'wx',mode:0o600});
  await assert.rejects(enable(false),ReadingLifecycleConflict);
  await assert.rejects(keep(),ReadingLifecycleConflict);
  await rm(active);
  await enable(false);await enable();await open();
  await writeFile(join(runtime,'dist','worker.mjs'),'invalid');
  await assert.rejects(open(),ReadingRuntimeUnavailable);
});
