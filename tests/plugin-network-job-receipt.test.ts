import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDiagnosticJob } from '../plugins/network-diagnostics/src/job-plan.ts';
import { projectReceiptFixture } from '../plugins/network-diagnostics/src/job-receipt.ts';
const request={schema:1,monitor:{schema:1,profile:'home',samples:3,egress:false},trigger:{kind:'manual'}};
const plan=planDiagnosticJob(request),identity={runId:'run-fixture',installationId:'install-fixture',approvalId:'approval-fixture'};
const event=(sequence:number,type:string,extra:Record<string,unknown>={})=>({sequence,at:new Date(Date.UTC(2026,0,1,0,0,sequence)).toISOString(),type,...extra});
const receipt=(events:unknown[])=>({schema:1,...identity,digest:plan.digest,events});
const started=event(1,'run-started'),local=event(2,'stage-started',{stage:'local'});
test('empty and partial fixture receipts retain honest stage states and no execution authority',()=>{
 const a=projectReceiptFixture(request,identity,receipt([]));assert.equal(a.state,'not-started');assert.equal(a.finishedStages,0);
 const b=projectReceiptFixture(request,identity,receipt([started,local]));assert.equal(b.state,'running');assert.equal(b.stages[0].state,'running');assert.equal(b.finishedStages,0);assert.equal(b.executionAuthority,false);
});
test('strict stage order and terminal completion require all real fixture events',()=>{
 const events:unknown[]=[started];let sequence=2;
 for(const s of plan.stages){events.push(event(sequence++,'stage-started',{stage:s.id}),event(sequence++,'stage-finished',{stage:s.id,outcome:'ok'}));}
 events.push(event(sequence,'run-finished',{outcome:'completed'}));
 const p=projectReceiptFixture(request,identity,receipt(events));assert.equal(p.state,'completed');assert.equal(p.finishedStages,plan.stages.length);
 assert.throws(()=>projectReceiptFixture(request,identity,receipt([started,event(2,'run-finished',{outcome:'completed'})])));
 assert.throws(()=>projectReceiptFixture(request,identity,receipt([started,event(2,'stage-started',{stage:'report'})])));
});
test('failed and cancelled fixtures preserve incomplete stages and reject later events',()=>{
 const failed=event(3,'stage-finished',{stage:'local',outcome:'failed'}),finish=event(4,'run-finished',{outcome:'failed'});
 const p=projectReceiptFixture(request,identity,receipt([started,local,failed,finish]));assert.equal(p.state,'failed');assert.equal(p.stages[1].state,'pending');
 assert.throws(()=>projectReceiptFixture(request,identity,receipt([started,local,failed,event(4,'stage-started',{stage:'series'})])));
 assert.throws(()=>projectReceiptFixture(request,identity,receipt([started,local,failed,finish,event(5,'run-started')])));
 const c=projectReceiptFixture(request,identity,receipt([started,local,event(3,'run-finished',{outcome:'cancelled'})]));assert.equal(c.state,'cancelled');assert.equal(c.stages[0].state,'interrupted');assert.equal(c.finishedStages,0);
});
test('binding, sequence, timestamp and exact fields reject forged or mismatched fixtures',()=>{
 for(const raw of [{...receipt([]),digest:'a'.repeat(64)},{...receipt([]),approvalId:'other'},{...receipt([]),authority:true},receipt([started,{...local,sequence:3}]),receipt([started,{...local,at:'2025-01-01T00:00:00.000Z'}]),receipt([{...started,progress:100}])])assert.throws(()=>projectReceiptFixture(request,identity,raw));
});
