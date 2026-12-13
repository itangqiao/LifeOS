import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packDirectory} from '../../../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {builtinPipe} from '../../../src/supervisor/builtin-pipe.mjs';

const id=builtinPipe.id,key=createHash('sha256').update(id).digest('hex');
const marker=async()=>Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package')));
async function setup(t:import('node:test').TestContext){
 const root=await mkdtemp(join(tmpdir(),'reading-owner-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const store=new FilesystemSupervisor(root);
 const owner=join(root,'business',key,'owner.json'),receipt=join(root,'installed',key,'receipt.json');
 const install=async()=>{const p=await store.readingBuiltinDetails();return store.installBuiltinReading(p.token,p.sha256);};
 const enable=async()=>store.setEnabled(id,true,(await store.status()).token);
 const keep=async()=>store.uninstall(id,{token:(await store.plan(id)).token,data:'keep'});
 return {root,store,owner,receipt,install,enable,keep};
}

test('data agreement survives activation, rebinds on trusted reinstall and rejects stale or incompatible metadata',async t=>{
 const {root,store,owner,receipt,install,enable,keep}=await setup(t);
 const binding=join(root,'installed',key,'data-binding.json');
 await install();const original=await readFile(owner),first=JSON.parse(await readFile(binding,'utf8'));
 assert.equal(JSON.parse(JSON.parse(original.toString()).signature).version,'0.1.0');
 assert.deepEqual(first.data,{id,schema:1,resources:['file:notes']});
 assert.equal(first.release.installation,JSON.parse(await readFile(receipt,'utf8')).installation);
 await enable();await store.withReadingNotes(async d=>writeFile(join(d,'history.txt'),'synthetic'));
 await keep();await install();await enable();
 const second=JSON.parse(await readFile(binding,'utf8'));
 assert.notEqual(second.release.installation,first.release.installation);
 assert.deepEqual(first.data,second.data);
 assert.deepEqual(await readFile(owner),original);
 assert.equal(await store.withReadingNotes(async d=>readFile(join(d,'history.txt'),'utf8')),'synthetic');
 const plan=await store.plan(id),before=await readFile(receipt);
 for(const bad of [first,{...second,data:{...second.data,schema:2}},{...second,data:{...second.data,id:'other.plugin'}},
  {...second,release:{...second.release,digest:'0'.repeat(64)}},{...second,release:{...second.release,version:'0.1.1'}}]){
  await writeFile(binding,JSON.stringify(bad));
  await assert.rejects(store.withReadingNotes(async()=>null),/binding mismatch/);
  await assert.rejects(store.uninstall(id,{token:plan.token,data:'purge',confirmPurge:id}),/binding mismatch/);
  assert.deepEqual(await readFile(owner),original);
  assert.deepEqual(await readFile(receipt),before);
 }
});

test('legacy owner remains byte-identical; retained orphan checkpoint blocks rebind before journal publication',async t=>{
 const {root,store,owner,install,enable,keep}=await setup(t);
 await store.install(await marker());const legacy=await readFile(owner);
 assert.equal(JSON.parse(JSON.parse(legacy.toString()).signature).version,'0.1.0');
 await enable();const dir=await store.withReadingNotes(async d=>d);
 await keep();await install();await enable();
 await store.withReadingNotes(async()=>null);
 assert.deepEqual(await readFile(owner),legacy);
 await keep();
 const workspace=join(dir,'transcriptions','work',randomUUID());
 await mkdir(workspace,{mode:0o700,recursive:true});
 const checkpoint=join(workspace,'pending-save.json');
 await writeFile(checkpoint,'synthetic pending result',{mode:0o600});
 await assert.rejects(install(),/待保存/);
 assert.equal(await readFile(checkpoint,'utf8'),'synthetic pending result');
 assert.deepEqual(await readFile(owner),legacy);
 assert.deepEqual(await readdir(join(root,'installed')),[]);
 assert.deepEqual(await readdir(join(root,'transactions')),[]);
});

test('failed trusted staging keeps the previous owner and history without publishing a receipt',async t=>{
 const {store,root,owner,install,enable,keep}=await setup(t);
 await install();await enable();
 const history=await store.withReadingNotes(async d=>join(d,'history.txt'));
 await writeFile(history,'prior archive');await keep();
 const original=await readFile(owner);
 // A child process resolves its own isolated release source. Only its copied
 // UI file is damaged after preview; no repository files or production trust pins change.
 const {cp}=await import('node:fs/promises');
 const {execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const cwd=join(root,'fixture-source');
 await cp('dist/builtins',join(cwd,'dist','builtins'),{recursive:true});
 const entry=new URL('../../../src/supervisor/filesystem.ts',import.meta.url);
 await promisify(execFile)(process.execPath,['--experimental-strip-types','--input-type=module','-e',`
  import {FilesystemSupervisor,ReadingRuntimeUnavailable} from ${JSON.stringify(entry.href)};
  import assert from 'node:assert/strict';
  const store=new FilesystemSupervisor(process.argv[1]);
  const p=await store.readingBuiltinDetails();
  const {writeFile}=await import('node:fs/promises');
  await writeFile('dist/builtins/knowledge.reading/ui/ui.js','// invalid',{mode:0o600});
  await assert.rejects(store.installBuiltinReading(p.token,p.sha256),ReadingRuntimeUnavailable);
 `,root],{cwd,env:{NODE_ENV:'test'},timeout:10000});
 assert.deepEqual(await readFile(owner),original);
 assert.equal(await readFile(history,'utf8'),'prior archive');
 assert.deepEqual(await readdir(join(root,'installed')),[]);
 assert.deepEqual(await readdir(join(root,'transactions')),[]);
 assert.equal((await install()).restoredData,true);
});
