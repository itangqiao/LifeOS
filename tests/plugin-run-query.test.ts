import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash,randomUUID } from 'node:crypto';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
import { readRunSnapshot } from '../src/supervisor/run-query.ts';
function record(pluginId='demo.worker'){
 const runId=randomUUID();
 return {runId,pluginId,version:'0.1.0',image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64),name:'lifeos-offline-'+createHash('sha256').update(pluginId).digest('hex').slice(0,32)+'-'+runId.slice(0,12)};
}
async function fixture(fn:(dir:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'lifeos-query-'));try{await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}
}
test('missing runtime store reads as empty without creating it',()=>fixture(async dir=>{
 const home=join(dir,'missing');const s=await readRunSnapshot(home);assert.equal(s.total,0);assert.equal(s.locked,false);assert.deepEqual(s.records,[]);
}));
test('read-only snapshot works during execution lock and projects only public summary fields',()=>fixture(async dir=>{
 const s=new RunReceipts(dir),r=record();
 await s.locked(async root=>{
  await s.journal(root,'private-daemon').begin(r);
  const data=await readRunSnapshot(dir);assert.equal(data.locked,true);assert.equal(data.total,1);
  assert.deepEqual(Object.keys(data.records[0]).sort(),['createdAt','pluginId','runId','state','version']);
  assert.equal(data.records[0].state,'pending');
  await s.journal(root,'private-daemon').finish(r.runId,'cleaned',0);
  assert.equal((await readRunSnapshot(dir)).records[0].exitCode,0);
 });
 assert.equal((await readRunSnapshot(dir)).locked,false);
}));
test('snapshot has bounded result count, deterministic sort, and preserves uncertainty',()=>fixture(async dir=>{
 const s=new RunReceipts(dir);
 await s.locked(async root=>{
  const j=s.journal(root,'daemon');for(let i=0;i<101;i++){const r=record();await j.begin(r);await j.finish(r.runId,'uncertain');}
 });
 const q=await readRunSnapshot(dir);assert.equal(q.total,101);assert.equal(q.records.length,100);assert.ok(q.records.every(r=>r.state==='uncertain'));
 for(let i=1;i<q.records.length;i++)assert.ok(q.records[i-1].createdAt>=q.records[i].createdAt);
}));
test('corrupt receipts fail rather than produce fabricated state',()=>fixture(async dir=>{
 await writeFile(join(dir,randomUUID()+'.json'),'{}');await assert.rejects(readRunSnapshot(dir),/invalid run receipt/);
}));

test('execution approval IDs are preserved across state changes and old receipts remain compatible',()=>fixture(async dir=>{
 const s=new RunReceipts(dir),linked=record(),legacy=record(),approvalId=randomUUID();
 await s.locked(async root=>{
  const j=s.journal(root,'daemon');await j.begin({...linked,approvalId});await j.finish(linked.runId,'cleaned',0);
  await j.begin(legacy);
  await assert.rejects(j.begin({...record(),approvalId:'invalid'}),/invalid run receipt/);
 });
 const q=await readRunSnapshot(dir);assert.equal(q.records.find(r=>r.runId===linked.runId)?.approvalId,approvalId);
 assert.equal(q.records.find(r=>r.runId===legacy.runId)?.approvalId,undefined);
}));

test('summary exposes recovery source but keeps container identity private',()=>fixture(async dir=>{
 const s=new RunReceipts(dir),r=record();
 await s.locked(async root=>{const j=s.journal(root,'daemon');await j.begin(r);await j.finish(r.runId,'cleaned',undefined,{source:'recovery',containerId:'b'.repeat(64)});});
 const summary=(await readRunSnapshot(dir)).records[0];
 assert.equal(summary.cleanupSource,'recovery');assert.equal(summary.exitCode,undefined);
 assert.equal('cleanupEvidence' in summary,false);assert.equal(JSON.stringify(summary).includes('b'.repeat(64)),false);
}));
