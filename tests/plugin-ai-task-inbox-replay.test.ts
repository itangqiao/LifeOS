import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,access,mkdir,readdir,readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runDailyTask,replayTaskInbox } from '../plugins/ai-intelligence/src/daily-task.ts';
import { readLocalInbox } from '../plugins/ai-intelligence/src/local-inbox.ts';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot } from '../plugins/ai-intelligence/src/membership.ts';
const t1='2026-12-10T01:00:00.000Z',t2='2026-12-10T17:00:00.000Z',now=()=>new Date('2026-12-11T03:00:00.000Z');
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
function deps(at:string,title:string,price='$20',memberAt=at){
 return {now,products:async()=>{const r=fixtureWithChatGPT();r.checkedAt=at;if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title=title;return r;},membership:async():Promise<MembershipSnapshot>=>({schema:1,checkedAt:memberAt,sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: '+price+' per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))})};
}
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-task-inbox-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('collection alone does not publish; separate opt-in publishes the selected daily candidates',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 const first=await runDailyTask({root,confirmed:true},deps(t2,'Changed'));
 assert.equal(first.candidateCount,1);assert.equal(first.inbox,undefined);await assert.rejects(access(join(root,'inbox')),/ENOENT/);
 const r=await replayTaskInbox({root,day:'2026-12-11',confirmed:true},now);
 assert.deepEqual(r,{day:'2026-12-11',status:'complete',published:1,existing:0,truncated:false});
 const again=await replayTaskInbox({root,day:'2026-12-11',confirmed:true},()=>new Date('2026-12-12T03:00:00.000Z'));
 assert.equal(again.status,'complete');if(again.status==='complete'){assert.equal(again.published,0);assert.equal(again.existing,1);}
 assert.equal((await readLocalInbox(join(root,'inbox')))[0].publishedAt,now().toISOString());
 assert.equal((await readdir(join(root,'product-history'))).length,2);
}));
test('single authorized run publishes only after completing the durable report',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 const result=await runDailyTask({root,confirmed:true,publishInbox:true},deps(t2,'Changed'));
 assert.equal(result.inbox?.[0].status,'complete');assert.match(await readFile(result.output,'utf8'),/AI 每日情报/);
 assert.equal((await readLocalInbox(join(root,'inbox'))).length,1);
}));
test('inbox failure preserves completed report and archives; offline replay retries without collecting',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 const dir=join(root,'inbox');await mkdir(dir);await mkdir(join(dir,'.lock'));
 const result=await runDailyTask({root,confirmed:true,publishInbox:true},deps(t2,'Changed'));
 assert.equal(result.status,'complete');assert.equal(result.inbox?.[0].status,'failed');await access(result.output);await access(join(dir,'.lock'));
 await rm(join(dir,'.lock'),{recursive:true});
 const replay=await replayTaskInbox({root,day:'2026-12-11',confirmed:true},now);
 assert.equal(replay.status,'complete');assert.equal((await readLocalInbox(dir)).length,1);
 assert.equal((await readdir(join(root,'product-history'))).length,2);
 assert.equal((await readdir(join(root,'reports'))).length,2);
}));
test('offline replay rejects unconfirmed, unobserved and concurrent requests',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 await assert.rejects(replayTaskInbox({root,day:'2026-12-10',confirmed:false},now),/explicit local inbox/);
 await assert.rejects(replayTaskInbox({root,day:'2026-12-12',confirmed:true},now),/no archived observations/);
 await mkdir(join(root,'.daily-task.lock'));
 await assert.rejects(replayTaskInbox({root,day:'2026-12-10',confirmed:true},now),/busy/);
 await access(join(root,'.daily-task.lock'));await assert.rejects(access(join(root,'inbox')),/ENOENT/);
}));
test('cross-midnight collection publishes candidates from both observation days',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 const r=await runDailyTask({root,confirmed:true,publishInbox:true},deps('2026-12-10T15:59:00.000Z','Changed','$25',t2));
 assert.equal(r.crossDay,true);assert.equal(r.day,'2026-12-11');
 assert.deepEqual(r.inbox?.map(s=>s.day),['2026-12-10','2026-12-11']);
 assert.equal((await readLocalInbox(join(root,'inbox'))).length,5);
}));
