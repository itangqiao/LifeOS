import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,writeFile,readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuntimeApprovals } from '../src/supervisor/runtime-approvals.ts';
import { readApprovalSnapshot } from '../src/supervisor/approval-query.ts';
const manifest={apiVersion:1,id:'demo.worker',name:'Worker',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
const approval={pluginId:manifest.id,version:manifest.version,image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64),profile:'offline-tool-v1'};
async function fixture(fn:(store:RuntimeApprovals,dir:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'lifeos-approval-query-'));try{await fn(new RuntimeApprovals(dir),dir);}finally{await rm(dir,{recursive:true,force:true});}
}
test('approval snapshot of missing store is empty and read-only',()=>fixture(async(_s,dir)=>{
 const q=await readApprovalSnapshot(join(dir,'missing'));assert.equal(q.total,0);assert.equal(q.locked,false);assert.deepEqual(await readdir(dir),[]);
}));
test('snapshot works during admitted run and exposes only summary fields',()=>fixture(async(s,dir)=>{
 const approved=await s.approve(manifest,approval);
 await s.withApproved(manifest,approval,async()=>{
  const q=await readApprovalSnapshot(dir);assert.equal(q.locked,true);assert.equal(q.total,1);
  assert.deepEqual(Object.keys(q.records[0]).sort(),['approvalId','pluginId','profile','state','updatedAt','version']);
  assert.equal(q.records[0].approvalId,approved.approvalId);assert.equal(q.records[0].state,'approved');
 });
 assert.equal((await readApprovalSnapshot(dir)).locked,false);
}));
test('revoked and replacement approvals reflect latest state without rewriting old identity',()=>fixture(async(s,dir)=>{
 const first=await s.approve(manifest,approval);await s.revoke(manifest.id);
 assert.equal((await readApprovalSnapshot(dir)).records[0].state,'revoked');
 const second=await s.approve(manifest,approval);const q=await readApprovalSnapshot(dir);
 assert.equal(q.total,1);assert.equal(q.records[0].approvalId,second.approvalId);assert.notEqual(first.approvalId,second.approvalId);
}));
test('corrupt approval record does not become an empty successful snapshot',()=>fixture(async(s,dir)=>{
 await s.approve(manifest,approval);const [file]=await readdir(dir);await writeFile(join(dir,file),'{}');
 await assert.rejects(readApprovalSnapshot(dir),/invalid approval record/);
}));
