import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureWithChatGPT,rawRelease,checkedAt } from './fixtures/ai-release-fixture.ts';
import { parseModelNotes,MODEL_NOTES_URL } from '../plugins/ai-intelligence/src/model-notes.ts';
import { CHATGPT_NOTES_URL } from '../plugins/ai-intelligence/src/chatgpt-notes.ts';
import { SOURCES,type ReleaseReport } from '../plugins/ai-intelligence/src/releases.ts';
import { collectFullIntelligence } from '../plugins/ai-intelligence/src/full-collection.ts';
import { rememberSources,readSourceMemory } from '../plugins/ai-intelligence/src/source-memory.ts';
import { summarizeChanges,renderChangeSummary } from '../plugins/ai-intelligence/src/change-summary.ts';
import { renderReport,buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
import { refreshIntelligenceResilient } from '../plugins/ai-intelligence/src/refresh.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const html='<h1>Model Release Notes</h1><h1>December 9, 2026</h1><h2>GPT-6 in ChatGPT</h2>';
const report=():ReleaseReport=>({...fixtureWithChatGPT(),models:{ok:true,value:parseModelNotes(html,new Date(checkedAt))}});
test('full collection adds model source without changing existing release inventory',async()=>{
 const calls:string[]=[];
 const result=await collectFullIntelligence(async input=>{
  const u=String(input);calls.push(u);
  if(u===MODEL_NOTES_URL)return new Response(html,{headers:{'content-type':'text/html'}});
  if(u===CHATGPT_NOTES_URL)return new Response('<h1>December 9, 2026</h1><h2>Fixture update</h2>',{headers:{'content-type':'text/html'}});
  const s=SOURCES.find(s=>u.includes('/repos/'+s.repo+'/releases'))!;
  return Response.json(u.endsWith('/latest')?rawRelease(s):[rawRelease(s)]);
 },()=>new Date(checkedAt));
 assert.equal(calls.length,6);assert.ok(result.models?.ok);assert.equal(result.sources.length,2);assert.match(renderReport(result),/成功请求 6\/6/);
});
test('model memory supports old schemas and retains independent success timestamp after failure',()=>{
 const first=report(),before=rememberSources(first),later=report();
 later.checkedAt='2026-12-11T12:00:00.000Z';later.models={ok:false,error:'HTTP 503'};
 const memory=rememberSources(later,before),page=renderReport(later,undefined,memory);
 assert.deepEqual(memory.models,before.models);assert.deepEqual(readSourceMemory(page),memory);
 assert.match(page,/模型公告采集失败：HTTP 503/);assert.match(page,/历史有效证据（非本次确认）/);assert.match(page,/成功请求 5\/6/);
 assert.equal(rememberSources(fixtureWithChatGPT()).models,undefined);
});
test('first observations and failed sources do not generate policy changes',()=>{
 const first=report(),summary=summarizeChanges(first);
 assert.equal(summary.events.length,0);assert.ok(summary.sources.some(s=>s.source==='OpenAI 模型'&&s.state==='first'));
 const later=report();later.models={ok:false,error:'HTTP 503'};
 const diff=summarizeChanges(later,rememberSources(first));
 assert.equal(diff.events.length,0);assert.ok(diff.sources.some(s=>s.source==='OpenAI 模型'&&s.state==='unavailable'));
});
test('timeline finds new notes and changed release metadata without treating vanished items as withdrawals',()=>{
 const before=report(),after=report();after.checkedAt='2026-12-11T12:00:00.000Z';
 if(after.chatgpt?.ok)after.chatgpt.value.notes=[{date:'2026-12-09',title:'New <script>note</script>'}];
 if(after.models?.ok)after.models.value.items=[];
 if(after.sources[0].latest.ok)after.sources[0].latest.value.title='Changed stable title';
 const summary=summarizeChanges(after,rememberSources(before));
 assert.equal(summary.events.length,2);assert.ok(summary.events.some(e=>e.source==='ChatGPT'&&e.kind==='new-index'&&e.precision==='day'));
 assert.ok(summary.events.some(e=>e.source==='Codex'&&e.kind==='changed-index'));
 assert.ok(summary.sources.some(s=>s.source==='OpenAI 模型'&&s.state==='unchanged'));
 const page=renderChangeSummary(summary);assert.match(page,/&lt;script&gt;note&lt;\/script&gt;/);assert.doesNotMatch(page,/<script>/);
});
test('new optional model source failure does not block successful product refresh',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-model-timeline-'));
 try{
  const m=new FilesystemSupervisor(root),p=buildIntelligencePackage(fixtureWithChatGPT(),manifest);
  await m.install(Buffer.from(JSON.stringify(p)));let s=await m.status();await m.setEnabled('ai.intelligence',true,s.token);s=await m.status();
  const failed=report();failed.models={ok:false,error:'HTTP 503'};
  const x=await refreshIntelligenceResilient(m,manifest,async()=>failed);assert.equal(x.models?.status,'unavailable');
  assert.match((await m.preview('ai.intelligence')).html,/暂无成功基线/);
  const good=report();await refreshIntelligenceResilient(m,manifest,async()=>good);
  const recovered=report();recovered.checkedAt='2026-12-11T12:00:00.000Z';recovered.models={ok:false,error:'HTTP 403'};
  const y=await refreshIntelligenceResilient(m,manifest,async()=>recovered);assert.equal(y.models?.status,'historical');
  const page=(await m.preview('ai.intelligence')).html;assert.match(page,/情报变化时间线/);assert.match(page,/GPT-6 in ChatGPT/);
  assert.deepEqual(await m.status(),s);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('model source evidence validates bounds and observation ordering',()=>{
 const bad=report();if(bad.models?.ok)bad.models.value.source='https://example.com';
 assert.throws(()=>rememberSources(bad),/invalid remembered model notes/);
 const later=report();if(later.models?.ok)later.models.value.checkedAt='2026-12-12T00:00:00.000Z';
 assert.throws(()=>rememberSources(later),/model observation follows collection/);
});
