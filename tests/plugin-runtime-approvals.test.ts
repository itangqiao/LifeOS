import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,writeFile,readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuntimeApprovals } from '../src/supervisor/runtime-approvals.ts';
const manifest={apiVersion:1,id:'demo.worker',name:'Worker',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
const approval={pluginId:manifest.id,version:manifest.version,image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64),profile:'offline-tool-v1'};
async function fixture(fn:(store:RuntimeApprovals,dir:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'lifeos-approval-'));try{await fn(new RuntimeApprovals(dir),dir);}finally{await rm(dir,{recursive:true,force:true});}
}
test('operator approval persists and absence prevents admission',()=>fixture(async(s,dir)=>{
 let called=false;
 await assert.rejects(s.withApproved(manifest,approval,async()=>{called=true;}),/matching active/);assert.equal(called,false);
 const a=await s.approve(manifest,approval);
 const other=new RuntimeApprovals(dir);assert.equal((await other.list())[0].approvalId,a.approvalId);
 assert.equal(await other.withApproved(manifest,approval,async r=>r.approvalId),a.approvalId);
}));
test('approval binds exact normalized manifest, version and image',()=>fixture(async(s)=>{
 await s.approve(manifest,approval);
 const denied=async(m:unknown,a:unknown)=>assert.rejects(s.withApproved(m,a,async()=>assert.fail('admitted')),/matching active/);
 await denied({...manifest,name:'Changed'},approval);
 await denied({...manifest,version:'0.2.0'},{...approval,version:'0.2.0'});
 await denied(manifest,{...approval,image:'ghcr.io/example/worker@sha256:'+'b'.repeat(64)});
}));
test('replacement requires revoke and reapproval uses new identity',()=>fixture(async(s)=>{
 const first=await s.approve(manifest,approval);await assert.rejects(s.approve(manifest,approval),/must be revoked/);
 assert.equal((await s.revoke(manifest.id)).state,'revoked');
 await assert.rejects(s.withApproved(manifest,approval,async()=>assert.fail('admitted')),/matching active/);
 const second=await s.approve(manifest,approval);assert.notEqual(first.approvalId,second.approvalId);
}));
test('approval lock rejects concurrent revoke and is released on failure',()=>fixture(async(s)=>{
 await s.approve(manifest,approval);
 await assert.rejects(s.withApproved(manifest,approval,async()=>{await assert.rejects(s.revoke(manifest.id),/locked/);throw Error('fixture failure');}),/fixture failure/);
 assert.equal((await s.revoke(manifest.id)).state,'revoked');
}));
test('malformed stored approval fails closed',()=>fixture(async(s,dir)=>{
 await s.approve(manifest,approval);const [file]=await readdir(dir);await writeFile(join(dir,file),'{}');
 await assert.rejects(s.withApproved(manifest,approval,async()=>assert.fail('admitted')),/invalid approval record/);
 await assert.rejects(s.list(),/invalid approval record/);
}));
