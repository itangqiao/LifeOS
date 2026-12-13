import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,mkdir,readFile,readdir,realpath,rename,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {policy} from '../src/builtin-ui/policy.ts';
import {verified} from '../src/builtin-ui/stage.ts';
import {FilesystemSupervisor,BuiltinUiRepairConflict} from '../src/supervisor/filesystem.ts';
import {readingPackage} from '../src/supervisor/builtin-registration.ts';

const id=policy.id,key=createHash('sha256').update(id).digest('hex');
async function fixture(t:import('node:test').TestContext,plain=false){
  const base=await realpath(await mkdtemp(join(tmpdir(),"lifeos-repair-ui-")));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const root=join(base,'store'),store=new FilesystemSupervisor(root);
  const installed=join(root,'installed',key),ui=join(installed,'ui'),runtime=join(installed,'runtime');
  const preview=await store.readingBuiltinDetails();
  if(plain)await store.install((await readingPackage()).bytes);
  else {
    await store.installBuiltinReading(preview.token,preview.sha256);
    // Model the old host's layout using only this fresh fixture.
    await rename(ui,join(base,'old-ui'));
    await rename(join(installed,'data-binding.json'),join(base,'binding'));
  }
  const active=await store.setEnabled(id,true,(await store.status()).token);
  const revision=active.statuses[0].activationRevision!;
  const hint=()=>store.canRepairBuiltinUi(id,revision),repair=()=>store.repairBuiltinUi(id,revision);
  return {base,root,installed,ui,runtime,active,store,revision,hint,repair};
}

test('legacy UI repair only publishes reviewed assets; activation, pending save, live reservation and receipt are unchanged',async t=>{
  const {root,installed,ui,runtime,active,store,hint,repair}=await fixture(t);
  const notes=join(root,'business',key,'notes'),task=randomUUID(),work=join(notes,'transcriptions','work',task);
  await mkdir(work,{recursive:true,mode:0o700});
  const lock=join(notes,'transcriptions','active.lock');await mkdir(lock,{mode:0o700});
  const retained=[join(work,'pending-save.json'),join(lock,'owner.json'),join(runtime,'active.json'),join(notes,'notes-v1.json')];
  for(const file of retained)await writeFile(file,randomUUID(),{flag:'wx',mode:0o600});
  retained.push(join(installed,'receipt.json'),join(root,'business',key,'owner.json'),join(runtime,'registration.json'));
  const snapshot=()=>Promise.all(retained.map(file=>readFile(file))),before=await snapshot();
  assert.equal(await hint(),true);
  assert.deepEqual(await readdir(join(root,'transactions')),[]);
  assert.deepEqual(await repair(),{repaired:true});
  assert.equal(await hint(),false);
  assert.deepEqual(await repair(),{repaired:false});
  for(const asset of [policy.style,policy.script])await verified(ui,asset,true);
  assert.deepEqual(await store.status(),active);assert.deepEqual(await snapshot(),before);
  assert.deepEqual(await readdir(join(root,'transactions')),[]);
});

test('probe cannot create a store; stale, disabled and locked states refuse repair',async t=>{
  const {base,root,store,ui,revision,active,hint,repair}=await fixture(t);
  const before=await readdir(base);
  assert.equal(await new FilesystemSupervisor(join(base,'missing')).canRepairBuiltinUi(id,revision),false);
  assert.deepEqual(await readdir(base),before);
  await assert.rejects(store.repairBuiltinUi(id,'0'.repeat(64)),BuiltinUiRepairConflict);
  const lock=join(root,'.lock');await mkdir(lock);
  assert.equal(await hint(),false);await assert.rejects(repair(),BuiltinUiRepairConflict);
  await rename(lock,join(base,'fixture-lock'));
  const disabled=await store.setEnabled(id,false,active.token);
  await assert.rejects(store.repairBuiltinUi(id,disabled.statuses[0].activationRevision!),BuiltinUiRepairConflict);
  await store.setEnabled(id,true,disabled.token);
  assert.equal(await hint(),false);await assert.rejects(repair(),BuiltinUiRepairConflict);
  await assert.rejects(readdir(ui),{code:'ENOENT'});
});

for(const kind of ['ordinary','broken-worker','existing','symlink']){
  test('repair refuses '+kind+' without replacing files',async t=>{
    const {base,root,ui,installed,runtime,hint,repair}=await fixture(t,kind==='ordinary');
    if(kind==='broken-worker')await writeFile(join(runtime,'dist','worker.mjs'),'changed');
    if(kind==='existing'){await mkdir(ui,{mode:0o700});await writeFile(join(ui,'untouched'),'preserve');}
    if(kind==='symlink')await symlink(join(base,'old-ui'),ui);
    const before=await readdir(installed);
    assert.equal(await hint(),false);
    await assert.rejects(repair(),BuiltinUiRepairConflict);
    assert.deepEqual(await readdir(installed),before);
    assert.deepEqual(await readdir(join(root,'transactions')),[]);
    if(kind==='existing')assert.equal(await readFile(join(ui,'untouched'),'utf8'),'preserve');
  });
}

test('pending removal suppresses the read-only repair hint without recovering or deleting its journal',async t=>{
  const {root,ui,hint,repair}=await fixture(t);
  const {CATALOG_REMOVAL_DIR}=await import('../src/supervisor/catalog-removal-store.ts');
  const pending=join(root,CATALOG_REMOVAL_DIR);
  await mkdir(pending,{mode:0o700,recursive:true});
  const journal=join(pending,'removal.json');
  await writeFile(journal,'unresolved',{flag:'wx',mode:0o600});
  assert.equal(await hint(),false);
  await assert.rejects(repair(),BuiltinUiRepairConflict);
  assert.equal(await readFile(journal,'utf8'),'unresolved');
  assert.deepEqual(await readdir(pending),['removal.json']);
  await assert.rejects(readdir(ui),{code:'ENOENT'});
});

test('two callers publish exactly one UI and preserve the installation',async t=>{
  const {root,revision,active,store,ui,repair}=await fixture(t);
  const peer=new FilesystemSupervisor(root);
  const replies=await Promise.allSettled([repair(),peer.repairBuiltinUi(id,revision)]);
  const published=replies.filter(r=>r.status==='fulfilled'&&r.value.repaired);
  assert.equal(published.length,1);
  for(const r of replies)if(r.status==='rejected')assert.ok(r.reason instanceof BuiltinUiRepairConflict);
  assert.deepEqual(await repair(),{repaired:false});
  assert.deepEqual(await store.status(),active);
  assert.deepEqual(await readdir(join(root,'transactions')),[]);
  for(const asset of [policy.style,policy.script])await verified(ui,asset,true);
});
