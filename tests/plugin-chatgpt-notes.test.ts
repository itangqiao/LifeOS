import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectChatGPTNotes,parseChatGPTNotes,CHATGPT_NOTES_URL,collectIntelligence } from '../plugins/ai-intelligence/src/chatgpt-notes.ts';
import { renderReport } from '../plugins/ai-intelligence/src/report.ts';
import { SOURCES } from '../plugins/ai-intelligence/src/releases.ts';
import { checkedAt,fixtureReport,rawRelease } from './fixtures/ai-release-fixture.ts';
const now=()=>new Date(checkedAt);
const html='<h1>ChatGPT release notes</h1><script>const s="<h1>December 10, 2026</h1><h2>Injected</h2>"</script><h1><b>December 9, 2026</b></h1><h2>Product &amp; plan</h2><h3>Availability</h3><h2>Product &amp; plan</h2><h2>Mobile update</h2><h1>December 8, 2026</h1><p>Update without heading</p><h1>November 27, 2026</h1><h2>Boundary</h2><h1>November 26, 2026</h1><h2>Old</h2>';
test('official date groups preserve calendar precision and deduplicate immediate titles',()=>{
 const r=parseChatGPTNotes(html,now());assert.equal(r.latestDate,'2026-12-09');assert.equal(r.windowDays,14);
 assert.deepEqual(r.notes,[{date:'2026-12-09',title:'Product & plan'},{date:'2026-12-09',title:'Mobile update'},{date:'2026-12-08',title:'查看该日期的官方更新记录'},{date:'2026-11-27',title:'Boundary'}]);
});
test('reject missing date structure, invalid dates, future-only dates and oversized responses',()=>{
 for(const raw of ['<h1>Unavailable</h1>','<h2>February 30, 2026</h2>','<h2>December 11, 2026</h2>'])assert.throws(()=>parseChatGPTNotes(raw,now()),/dated release-note headings not found/);
 assert.throws(()=>parseChatGPTNotes('x'.repeat(8*1024*1024+1),now()),/size limit/);
 const old=parseChatGPTNotes('<h2>November 1, 2026</h2><h3>Old note</h3>',now());
 assert.equal(old.latestDate,'2026-11-01');assert.deepEqual(old.notes,[]);
});
test('accept alternate heading levels, cap titles and expose truncation',()=>{
 const r=parseChatGPTNotes('<h2>December 9, 2026</h2>'+Array.from({length:42},(_,i)=>'<h3>Note '+i+'</h3>').join(''),now());
 assert.equal(r.notes.length,40);assert.equal(r.truncated,true);
});
test('collector rejects HTTP errors and wrong content type and uses fixed source',async()=>{
 const ok=await collectChatGPTNotes(async(url,opt)=>{
  assert.equal(url,CHATGPT_NOTES_URL);assert.equal(opt?.redirect,'error');assert.ok(opt?.signal);
  return new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}});
 },now);
 assert.equal(ok.ok,true);
 const denied=await collectChatGPTNotes(async()=>new Response('private upstream body',{status:403}),now);
 assert.deepEqual(denied,{ok:false,error:'HTTP 403'});
 const wrong=await collectChatGPTNotes(async()=>new Response(html,{headers:{'content-type':'application/json'}}),now);assert.equal(wrong.ok,false);
});
test('combined collection includes official notes and legacy releases and report escapes titles',async()=>{
 const seen:string[]=[];
 const report=await collectIntelligence(async(input)=>{
  const url=String(input);seen.push(url);
  if(url===CHATGPT_NOTES_URL)return new Response('<h1>December 9, 2026</h1><h2>&lt;script&gt;example&lt;/script&gt;</h2>',{headers:{'content-type':'text/html'}});
  const s=SOURCES.find(s=>url.includes('/repos/'+s.repo+'/releases'))!;
  return Response.json(url.endsWith('/latest')?rawRelease(s):[rawRelease(s)]);
 },now);
 assert.equal(seen.length,5);assert.ok(report.chatgpt?.ok);assert.equal(report.sources.length,2);
 const page=renderReport(report);assert.match(page,/成功请求 5\/5/);assert.match(page,/ChatGPT 产品更新/);assert.match(page,/公告日期未提供精确时间/);assert.match(page,/&lt;script&gt;example&lt;\/script&gt;/);assert.doesNotMatch(page,/<script>/);
 const failed=fixtureReport();failed.chatgpt={ok:false,error:'HTTP 503'};assert.match(renderReport(failed),/ChatGPT 公告采集失败：HTTP 503/);assert.match(renderReport(failed),/成功请求 4\/5/);
});
