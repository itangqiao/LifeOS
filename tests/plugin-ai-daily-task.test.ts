import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,access,mkdir,readdir,readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runDailyTask,type DailyTaskProgress } from '../plugins/ai-intelligence/src/daily-task.ts';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot } from '../plugins/ai-intelligence/src/membership.ts';
const at='2026-12-10T12:00:00.000Z';
const product=()=>fixtureWithChatGPT();
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
const member=():MembershipSnapshot=>({schema:1,checkedAt:at,sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: $20 per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))});
const deps={products:async()=>product(),membership:async()=>member()};
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-task-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('missing explicit consent prevents any filesystem or collector action',()=>fixture(async root=>{
 const dest=join(root,'missing');await assert.rejects(runDailyTask({root:dest,confirmed:false},{products:async()=>{throw Error('unexpected network');},membership:deps.membership}),/explicit local collection/);
 await assert.rejects(access(dest),/ENOENT/);
}));
test('single run collects both sources, archives observations and reports real stage completions',()=>fixture(async root=>{
 const events:DailyTaskProgress[]=[],r=await runDailyTask({root,confirmed:true,onProgress:e=>events.push(e)},deps);
 assert.equal(r.status,'complete');assert.equal(r.successes,9);assert.equal(r.candidateCount,0);
 assert.deepEqual(events.map(e=>[e.stage,e.state,e.completed]),[['collect','started',0],['collect','completed',1],['archive','started',1],['archive','completed',2],['report','started',2],['report','completed',3]]);
 assert.match(await readFile(r.output,'utf8'),/AI 每日情报/);
 assert.equal((await readdir(join(root,'product-history'))).length,1);assert.equal((await readdir(join(root,'membership-history'))).length,1);
 await assert.rejects(access(join(root,'.daily-task.lock')),/ENOENT/);
}));
test('partial and all failed observations produce honest result states',()=>fixture(async root=>{
 const failed=()=>{const r=product();for(const s of r.sources){s.latest={ok:false,error:'HTTP 403'};s.recent={ok:false,error:'HTTP 403'};}r.chatgpt={ok:false,error:'HTTP 503'};return r;};
 const partial=await runDailyTask({root:join(root,'partial'),confirmed:true},{products:async()=>failed(),membership:deps.membership});
 assert.equal(partial.status,'partial');assert.equal(partial.successes,4);
 const all=await runDailyTask({root:join(root,'all'),confirmed:true},{products:async()=>failed(),membership:async()=>({...member(),sources:MEMBERSHIP_SOURCES.map(s=>({id:s.id,url:s.url,status:'error',error:'HTTP 503'}))})});
 assert.equal(all.status,'unavailable');assert.equal(all.successes,0);assert.match(await readFile(all.output,'utf8'),/本次采集失败/);
}));
test('busy lock prevents network and failures release only this run lock',()=>fixture(async root=>{
 const lock=join(root,'.daily-task.lock');await mkdir(lock);await assert.rejects(runDailyTask({root,confirmed:true},deps),/busy/);await access(lock);await rm(lock,{recursive:true});
 const events:DailyTaskProgress[]=[];
 await assert.rejects(runDailyTask({root,confirmed:true,onProgress:e=>events.push(e)},{products:async()=>{throw Error('fixture collection exception');},membership:deps.membership}),/fixture collection exception/);
 assert.equal(events.at(-1)?.state,'failed');assert.equal(events.at(-1)?.completed,0);await assert.rejects(access(lock),/ENOENT/);
}));
