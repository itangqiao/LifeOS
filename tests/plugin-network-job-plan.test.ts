import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDiagnosticJob,parseDiagnosticRequest } from '../plugins/network-diagnostics/src/job-plan.ts';
const monitor={schema:1,profile:'home',samples:3,egress:false};
const manual={schema:1,monitor,trigger:{kind:'manual'}};
test('offline diagnostic preflight has stable normalized digest and never grants execution',()=>{
 const a=planDiagnosticJob(manual),b=planDiagnosticJob({trigger:{kind:'manual'},monitor:{egress:false,samples:3,profile:'home',schema:1},schema:1});
 assert.equal(a.digest,b.digest);assert.equal(a.execution,'blocked-pending-kernel-contract');
 assert.equal(a.qualitySamplesUpperBound,18);assert.deepEqual(a.stages.map(s=>s.id),['local','series','history','report']);
 assert.ok(!a.permissionIntents.includes('persistent-schedule'));assert.ok(!a.permissionIntents.includes('public-egress-observation'));
});
test('explicit proxy, exit, trace and scheduled options expand only their declared plan',()=>{
 const plan=planDiagnosticJob({schema:1,monitor:{...monitor,samples:5,egress:true,httpPort:7890,socksPort:7891,trace:{tool:'mtr',family:4,target:'1.1.1.1'}},trigger:{kind:'scheduled',intervalMinutes:15}});
 assert.equal(plan.qualitySamplesUpperBound,60);assert.equal(plan.stages.find(s=>s.id==='quality')?.requestUpperBound,4);
 for(const p of ['explicit-loopback-http','explicit-loopback-socks','public-egress-observation','authorized-public-target','persistent-schedule'])assert.ok(plan.permissionIntents.includes(p));
 assert.notEqual(plan.digest,planDiagnosticJob(manual).digest);
 assert.equal(plan.execution,'blocked-pending-kernel-contract');
});
test('request rejects arbitrary commands, private trace targets and unsafe intervals',()=>{
 for(const input of [{...manual,authorization:'approved'},{...manual,monitor:{...monitor,command:'curl'}},{...manual,monitor:{...monitor,trace:{tool:'mtr',family:4,target:'127.0.0.1'}}},{...manual,trigger:{kind:'scheduled',intervalMinutes:1}},{...manual,trigger:{kind:'scheduled',intervalMinutes:1441}},{...manual,trigger:{kind:'manual',intervalMinutes:15}}])assert.throws(()=>parseDiagnosticRequest(input));
});
