import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectReleases,parseRelease,SOURCES } from '../plugins/ai-intelligence/src/releases.ts';
import { renderReport,buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { checkedAt,rawRelease,fixtureReport } from './fixtures/ai-release-fixture.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const sourceFor=(url:string)=>SOURCES.find(s=>url.includes('/repos/'+s.repo+'/releases'))!;
test('release metadata requires trusted source URL and valid publication/flags',()=>{
 const s=SOURCES[0],raw=rawRelease(s);
 assert.equal(parseRelease(raw,s)?.tag,'v1.0.0');
 assert.equal(parseRelease({...raw,draft:true},s),null);
 for(const fields of [{html_url:'https://example.com/x'},{html_url:'https://github.com/google-gemini/gemini-cli/releases/tag/v1'},{published_at:'invalid'},{prerelease:'true'}])assert.throws(()=>parseRelease({...raw,...fields},s));
});
test('collector uses only fixed official endpoints, separates stable and recent, deduplicates and sorts',async()=>{
 const calls:string[]=[];
 const mock:typeof fetch=async(input,options)=>{
  const u=String(input),s=sourceFor(u);assert.ok(s);assert.equal(options?.redirect,'error');assert.ok(options?.signal);calls.push(u);
  if(u.endsWith('/latest'))return json(rawRelease(s));
  assert.ok(u.endsWith('?per_page=10'));
  return json([rawRelease(s),rawRelease(s,'preview',{prerelease:true,published_at:'2026-12-10T10:00:00Z'}),rawRelease(s),rawRelease(s,'draft',{draft:true})]);
 };
 const report=await collectReleases(mock,()=>new Date(checkedAt));assert.equal(calls.length,4);assert.equal(report.checkedAt,checkedAt);
 for(const s of report.sources){
  assert.ok(s.latest.ok&&s.recent.ok);assert.equal(s.latest.value.prerelease,false);assert.deepEqual(s.recent.value.map(r=>r.tag),['preview','v1.0.0']);
 }
});
test('partial source failures are shown and total failure refuses package generation',async()=>{
 const mock:typeof fetch=async(input)=>String(input).includes(SOURCES[0].repo)?json(rawRelease(SOURCES[0])):json({private:'do not expose'},403);
 const report=await collectReleases(mock,()=>new Date(checkedAt));
 assert.equal(report.sources[1].latest.ok,false);assert.match(renderReport(report),/HTTP 403/);assert.doesNotMatch(renderReport(report),/do not expose/);
 assert.equal(buildIntelligencePackage(report,manifest).manifest.id,'ai.intelligence');
 const failed=await collectReleases(async()=>json({},503),()=>new Date(checkedAt));
 assert.throws(()=>buildIntelligencePackage(failed,manifest),/all release requests failed/);
});
test('oversized declared and streamed responses fail without retaining upstream payload',async()=>{
 for(const fetcher of [
  async()=>new Response('small',{headers:{'content-length':String(5*1024*1024)}}),
  async()=>new Response(new Uint8Array(4*1024*1024+1))
 ]){
  const report=await collectReleases(fetcher,()=>new Date(checkedAt));
  assert.ok(report.sources.every(s=>!s.latest.ok&&!s.recent.ok));
  assert.match(renderReport(report),/response exceeds size limit/);
 }
});
test('render uses publication window, escapes upstream text and marks static limited scope',()=>{
 const html=renderReport(fixtureReport());
 assert.match(html,/AI 产品情报/);assert.match(html,/过去 24 小时/);assert.match(html,/成功请求 4\/4/);
 assert.equal((html.match(/Fixture stable<\/p>/g)??[]).length,2);
 assert.equal((html.match(/Fixture preview<\/p>/g)??[]).length,2);
 assert.match(html,/&lt;script&gt;not executable&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>/); assert.deepEqual([...html.matchAll(/<a\b[^>]*>/g)].map(m=>m[0]),['<a href="#intelligence-codex">']);
 assert.match(html,/最多 10 条/);assert.match(html,/暂不覆盖 ChatGPT/);
});
test('generated real plugin package supports install, enable, preview, disable and physical uninstall',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-intelligence-'));
 try{
  const manager=new FilesystemSupervisor(root),pkg=buildIntelligencePackage(fixtureReport(),manifest);
  await manager.install(Buffer.from(JSON.stringify(pkg)));let state=await manager.status();
  assert.equal(state.statuses[0].desiredEnabled,false);await assert.rejects(manager.preview('ai.intelligence'),/inactive/);
  state=await manager.setEnabled('ai.intelligence',true,state.token);assert.match((await manager.preview('ai.intelligence')).html,/OpenAI Codex/);
  await manager.setEnabled('ai.intelligence',false,state.token);const plan=await manager.plan('ai.intelligence');
  assert.deepEqual(plan.businessData,[]);assert.deepEqual((await manager.uninstall('ai.intelligence',{token:plan.token,data:'keep'})).removed,['ai.intelligence']);assert.deepEqual(await manager.list(),[]);
 }finally{await rm(root,{recursive:true,force:true});}
});
