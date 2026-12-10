import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseModelNotes,collectModelNotes,MODEL_NOTES_URL } from '../plugins/ai-intelligence/src/model-notes.ts';
import { renderModelNotesReport } from '../plugins/ai-intelligence/src/model-notes-report.ts';
const now=()=>new Date('2026-12-11T00:00:00.000Z');
const page='<main><h1>Model Release Notes</h1><h1>December 10, 2026</h1><h2>Model configurations in the OpenAI API</h2><p>API access, not ChatGPT.</p><h1>December 9, 2026</h1><h2>Upcoming retirement of GPT-5.6 Sol</h2><p>We plan to retire this model in ChatGPT Work and Codex next month.</p><h2>GPT-6.1 Terra</h2><p>Available in Work and Codex.</p><h2>Updates to the Model Spec</h2><p>ChatGPT guidelines.</p><h1>September 13, 2026</h1><h2>Introducing GPT-6 in ChatGPT</h2><p>Rollout.</p><h1>September 12, 2026</h1><h2>GPT-5 model in ChatGPT</h2><p>Older note.</p></main>';
test('model index selects product-related dated notes and excludes API and Model Spec headings',()=>{
 const r=parseModelNotes(page,now());
 assert.equal(r.latestRelevantDate,'2026-12-09');assert.equal(r.items.length,3);
 const retirement=r.items.find(n=>n.kind==='retirement')!;
 assert.equal(retirement.date,'2026-12-09');assert.ok(retirement.mentionedSurfaces.includes('work'));assert.ok(retirement.mentionedSurfaces.includes('codex'));
 assert.equal(r.items.at(-1)?.date,'2026-09-13');
 assert.ok(r.items.every(n=>!n.title.includes('API')&&!n.title.includes('Model Spec')));
});
test('model note dates are precise, future sections ignored and nested headings not separate notes',()=>{
 const r=parseModelNotes('<h1>Model Release Notes</h1><h1>December 12, 2026</h1><h2>GPT-6 in ChatGPT</h2><h1>December 10, 2026</h1><h2>GPT-6 in ChatGPT</h2><h3>Availability</h3><p>For Codex.</p><h2>GPT-6 in ChatGPT</h2>',now());
 assert.equal(r.items.length,1);assert.equal(r.items[0].date,'2026-12-10');
});
test('unknown article or broken date structure fails closed',()=>{
 for(const raw of ['<h1>Sign in</h1>', '<h1>Model Release Notes</h1>', '<h1>Model Release Notes</h1><h1>February 30, 2026</h1><h2>GPT-6 in ChatGPT</h2>'])assert.throws(()=>parseModelNotes(raw,now()));
});
test('API-only valid index distinguishes empty result from parsing failure',()=>{
 const r=parseModelNotes('<h1>Model Release Notes</h1><h1>December 10, 2026</h1><h2>GPT-6 in API</h2><p>ChatGPT mention.</p>',now());
 assert.deepEqual(r.items,[]);assert.equal(r.latestRelevantDate,null);
});
test('bounded collection and fixed official URL, HTTP errors and wrong content handled',async()=>{
 const r=await collectModelNotes(async(url,opt)=>{assert.equal(url,MODEL_NOTES_URL);assert.equal(opt?.redirect,'error');assert.ok(opt?.signal);return new Response(page,{headers:{'content-type':'text/html'}});},now);
 assert.ok(r.ok);
 assert.deepEqual(await collectModelNotes(async()=>new Response('private error body',{status:403}),now),{ok:false,error:'HTTP 403'});
 assert.equal((await collectModelNotes(async()=>new Response(page,{headers:{'content-type':'application/json'}}),now)).ok,false);
 assert.deepEqual(await collectModelNotes(async()=>new Response('small',{headers:{'content-type':'text/html','content-length':String(9*1024*1024)}}),now),{ok:false,error:'response exceeds size limit'});
});
test('report escapes untrusted title and distinguishes announcement date from availability',()=>{
 const r=parseModelNotes('<h1>Model Release Notes</h1><h1>December 10, 2026</h1><h2>GPT-6 in ChatGPT &lt;script&gt;test&lt;/script&gt;</h2>',now());
 const html=renderModelNotesReport(r);
 assert.match(html,/&lt;script&gt;test&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.match(html,/公告日期不代表生效日期/);
});
