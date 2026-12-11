import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultDraft,previewDraft,draftFromRequest } from '../plugins/network-diagnostics/src/job-editor.ts';
import { projectDiagnosticJob } from '../plugins/network-diagnostics/src/job-view.ts';
test('default editor preview is blocked, with no invented runtime progress or authorization',()=>{
 const r=previewDraft(defaultDraft());assert.equal(r.valid,true);
 if(!r.valid)throw Error('fixture');
 assert.equal(r.view.progress,null);assert.equal(r.view.status,'blocked-pending-kernel-contract');assert.equal(r.view.schedule,null);
 assert.ok(r.view.stages.every(s=>s.state==='blocked'));assert.equal(r.view.httpsSamplesUpperBound,18);
 assert.throws(()=>projectDiagnosticJob({...r.request,progress:100}));
});
test('disabled fields are excluded and invalid enabled fields get field-level errors',()=>{
 const d={...defaultDraft(),httpPort:'bad',traceTarget:'127.0.0.1',intervalMinutes:'0'};
 const a=previewDraft(d);assert.equal(a.valid,true);if(a.valid){assert.equal(a.request.monitor.httpPort,undefined);assert.equal(a.request.monitor.trace,undefined);}
 const b=previewDraft({...d,httpEnabled:true,traceEnabled:true,scheduled:true});assert.equal(b.valid,false);
 if(!b.valid){assert.deepEqual(Object.keys(b.errors).sort(),['httpPort','intervalMinutes','traceTarget']);assert.equal(b.view,null);}
});
test('normalized configuration round trips and schedule shows theoretical run upper bound only',()=>{
 const d={...defaultDraft(),samples:'5',httpEnabled:true,socksEnabled:true,traceEnabled:true,traceFamily:6 as const,traceTarget:'2606:4700:4700::1111',egress:true,scheduled:true,intervalMinutes:'17'};
 const a=previewDraft(d);assert.equal(a.valid,true);if(!a.valid)throw Error('fixture');
 assert.equal(a.view.httpsSamplesUpperBound,60);assert.deepEqual(a.view.schedule,{intervalMinutes:17,dailyRunsUpperBound:85});
 const b=previewDraft(draftFromRequest(a.request));assert.equal(b.valid,true);if(b.valid)assert.equal(b.view.digest,a.view.digest);
 assert.equal(a.view.progress,null);
});
test('invalid input and arbitrary authorization never survive restoration',()=>{
 assert.throws(()=>draftFromRequest({schema:1,monitor:{schema:1,profile:'home',samples:3,egress:false},trigger:{kind:'manual'},grant:'yes'}));
 const r=previewDraft({...defaultDraft(),profile:'../escape',samples:'2.5',socksEnabled:true,socksPort:'65536'});
 assert.equal(r.valid,false);if(!r.valid)assert.deepEqual(Object.keys(r.errors).sort(),['profile','samples','socksPort']);
});
