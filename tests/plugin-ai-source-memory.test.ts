import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { rememberSources,readSourceMemory,sourceMemoryComment,requireFallbacks } from '../plugins/ai-intelligence/src/source-memory.ts';
import { renderReport,buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
import { refreshIntelligenceResilient } from '../plugins/ai-intelligence/src/refresh.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const old=()=>fixtureWithChatGPT();
const next=()=>{const r=old();r.checkedAt='2026-12-11T12:00:00.000Z';if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title='New ChatGPT fixture';return r;};
test('source memory round trips bounded independent successful observations',()=>{
 const first=old(),memory=rememberSources(first),html=renderReport(first);
 assert.deepEqual(readSourceMemory(html),memory);
 assert.equal(readSourceMemory('<html>legacy</html>'),undefined);
 assert.throws(()=>readSourceMemory(sourceMemoryComment(memory)+sourceMemoryComment(memory)),/marker/);
 assert.throws(()=>readSourceMemory('<!--lifeos-intelligence-source-memory-v1:bad!-->'),/encoding/);
});
test('partial failures preserve separate successful observation times and current failure status',()=>{
 const initial=rememberSources(old()),r=next();
 r.sources[0].latest={ok:false,error:'HTTP 403'};
 r.sources[1].recent={ok:false,error:'HTTP 503'};
 const memory=rememberSources(r,initial);requireFallbacks(r,memory);
 assert.equal(memory.releases[0].latest?.checkedAt,initial.releases[0].latest?.checkedAt);
 assert.equal(memory.releases[0].recent?.checkedAt,r.checkedAt);
 assert.equal(memory.releases[1].recent?.checkedAt,initial.releases[1].recent?.checkedAt);
 assert.equal(memory.chatgpt?.checkedAt,r.checkedAt);
 const page=renderReport(r,undefined,memory);assert.match(page,/成功请求 3\/5/);assert.match(page,/HTTP 403/);assert.match(page,/历史有效证据（非本次确认）/);
 assert.match(page,/Fixture preview/); // old recent window, anchored to its own successful time
 assert.match(page,/New ChatGPT fixture/);
 assert.deepEqual(readSourceMemory(page),memory);
});
test('missing baseline and all-failed observations are rejected without claiming success',()=>{
 const r=next();r.sources[0].latest={ok:false,error:'HTTP 403'};
 assert.throws(()=>requireFallbacks(r,rememberSources(r)),/missing successful source baseline/);
 const first=rememberSources(old());for(const s of r.sources){s.latest={ok:false,error:'HTTP 403'};s.recent={ok:false,error:'HTTP 403'};}
 r.chatgpt={ok:false,error:'HTTP 503'};
 assert.throws(()=>requireFallbacks(r,rememberSources(r,first)),/all product sources failed/);
});
test('corrupted source metadata and older observation times fail closed',()=>{
 const memory=rememberSources(old()),r=next();
 const bad=structuredClone(memory);bad.releases[0].latest!.value.url='https://example.com';
 assert.throws(()=>sourceMemoryComment(bad));
 const future=rememberSources(r);
 assert.throws(()=>rememberSources(old(),future),/predates/);
});
async function fixture(fn:(manager:FilesystemSupervisor)=>Promise<void>,legacy=false){
 const root=await mkdtemp(join(tmpdir(),'lifeos-source-memory-'));
 try{
  const m=new FilesystemSupervisor(root);let pkg=buildIntelligencePackage(old(),manifest);
  if(legacy){const f=pkg.files[0],html=Buffer.from(f.content,'base64').toString('utf8').replace(/<!--lifeos-intelligence-source-memory-v1:[\s\S]*?-->/,'');const b=Buffer.from(html);pkg={...pkg,files:[{...f,content:b.toString('base64'),bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')}]};}
  await m.install(Buffer.from(JSON.stringify(pkg)));const s=await m.status();await m.setEnabled('ai.intelligence',true,s.token);await fn(m);
 }finally{await rm(root,{recursive:true,force:true});}
}
test('resilient installed refresh retains historical source during 403 and restores fresh evidence after recovery',()=>fixture(async m=>{
 const before=await m.status(),r=next();r.sources[0].latest={ok:false,error:'HTTP 403'};
 const result=await refreshIntelligenceResilient(m,manifest,async()=>r);
 assert.equal(result.sources[0].latest.status,'historical');assert.deepEqual(await m.status(),before);
 const html=(await m.preview('ai.intelligence')).html;assert.match(html,/New ChatGPT fixture/);assert.match(html,/HTTP 403/);
 const recovered=next();recovered.checkedAt='2026-12-11T13:00:00.000Z';
 assert.equal((await refreshIntelligenceResilient(m,manifest,async()=>recovered)).sources[0].latest.status,'fresh');
 assert.doesNotMatch((await m.preview('ai.intelligence')).html,/历史有效证据（非本次确认）/);
}));
test('old installed page without metadata retains content until full successful baseline is seeded',()=>fixture(async m=>{
 const before=await m.preview('ai.intelligence'),r=next();r.sources[0].latest={ok:false,error:'HTTP 403'};
 await assert.rejects(refreshIntelligenceResilient(m,manifest,async()=>r),/missing successful source baseline/);assert.deepEqual(await m.preview('ai.intelligence'),before);
 await refreshIntelligenceResilient(m,manifest,async()=>next());
 assert.ok(readSourceMemory((await m.preview('ai.intelligence')).html));
},true));
