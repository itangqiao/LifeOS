import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,mkdir,writeFile,symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
const runId='11111111-1111-4111-8111-111111111111',pluginId='demo.worker';
const base={runId,pluginId,version:'0.1.0',image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64),name:'lifeos-offline-'+createHash('sha256').update(pluginId).digest('hex').slice(0,32)+'-'+runId.slice(0,12)};
async function fixture(fn:(s:RunReceipts,dir:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'lifeos-runs-'));try{await fn(new RunReceipts(dir),dir);}finally{await rm(dir,{recursive:true,force:true});}
}
test('run receipts persist approval identity and pending state before execution, then atomic finish',()=>fixture(async(s,dir)=>{
 await s.locked(async root=>{await s.journal(root,'daemon-a').begin(base);assert.equal((await s.read(root,runId)).state,'pending');});
 await new RunReceipts(dir).locked(async root=>{await s.journal(root,'daemon-a').finish(runId,'cleaned',7);});
 await s.locked(async root=>{const [r]=await s.list(root);assert.equal(r.exitCode,7);assert.equal(r.state,'cleaned');assert.equal(r.image,base.image);assert.equal(r.daemon,'daemon-a');});
}));
test('uncertain receipts remain discoverable across repeated reconciliation',()=>fixture(async(s)=>{
 await s.locked(async root=>{const j=s.journal(root,'daemon-a');await j.begin(base);await j.finish(runId,'uncertain');await j.finish(runId,'uncertain');assert.equal((await s.list(root))[0].state,'uncertain');});
}));
test('duplicate run, mismatched daemon and malformed identity fail closed',()=>fixture(async(s)=>{
 await s.locked(async root=>{
  const j=s.journal(root,'daemon-a');await j.begin(base);
  await assert.rejects(j.begin(base));await assert.rejects(s.journal(root,'daemon-b').finish(runId,'cleaned'),/daemon mismatch/);
  await assert.rejects(s.read(root,'../secret'),/invalid run ID/);await assert.rejects(s.read(root,runId+'\n'),/invalid run ID/);
  await assert.rejects(j.begin({...base,runId:'22222222-2222-4222-8222-222222222222'}),/invalid run receipt/);
  assert.equal((await s.read(root,runId)).state,'pending');
 });
}));
test('receipt lock prevents concurrent execution or recovery',()=>fixture(async(s,dir)=>{
 await s.locked(async()=>{await assert.rejects(new RunReceipts(dir).locked(async()=>{}),/locked/);});
 await mkdir(join(dir,'.lock'));await assert.rejects(s.locked(async()=>{}),/locked/);
}));
test('corrupt and symlink receipts refuse inspection',()=>fixture(async(s,dir)=>{
 await writeFile(join(dir,'other'),'{}');
 await symlink(join(dir,'other'),join(dir,runId+'.json'));
 await s.locked(async root=>{await assert.rejects(s.read(root,runId),/unsafe/);});
 await rm(join(dir,runId+'.json'));await writeFile(join(dir,runId+'.json'),'{}');
 await s.locked(async root=>{await assert.rejects(s.read(root,runId),/invalid/);});
}));

test('specific receipt can be read while writer lock is held',()=>fixture(async(s)=>{
 await s.locked(async root=>{
  await s.journal(root,'daemon-a').begin(base);
  assert.equal((await s.readCurrent(runId)).state,'pending');
  await assert.rejects(s.readCurrent('../other'),/invalid run ID/);
 });
}));

test('verified recovery preserves affirmative evidence without inventing exit status',()=>fixture(async(s)=>{
 await s.locked(async root=>{
  const j=s.journal(root,'daemon-a');await j.begin(base);await j.finish(runId,'uncertain');
  await j.finish(runId,'cleaned',undefined,{source:'recovery',containerId:'a'.repeat(64)});
  const first=await s.read(root,runId);assert.equal(first.state,'cleaned');assert.equal(first.exitCode,undefined);
  assert.equal(first.cleanupEvidence?.previousState,'uncertain');assert.equal(first.cleanupEvidence?.source,'recovery');
  assert.ok(Date.parse(first.cleanupEvidence!.observedAt));
  await j.finish(runId,'cleaned');assert.deepEqual((await s.read(root,runId)).cleanupEvidence,first.cleanupEvidence);
  await assert.rejects(j.finish(runId,'uncertain'),/cannot regress/);
 });
}));
test('invalid removal evidence is rejected and prior pending record stays intact',()=>fixture(async(s)=>{
 await s.locked(async root=>{
  const j=s.journal(root,'daemon-a');await j.begin(base);
  await assert.rejects(j.finish(runId,'cleaned',undefined,{source:'recovery',containerId:'bad'}),/invalid cleanup evidence/);
  await assert.rejects(j.finish(runId,'uncertain',undefined,{source:'recovery',containerId:'a'.repeat(64)}),/invalid cleanup evidence/);
  assert.equal((await s.read(root,runId)).state,'pending');
 });
}));
