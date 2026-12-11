import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,access,readdir,readFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {collectDailyObservations,publishDailyObservations,runDailyTask} from '../plugins/ai-intelligence/src/daily-task.ts';
import {readLocalInbox} from '../plugins/ai-intelligence/src/local-inbox.ts';
import {MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot} from '../plugins/ai-intelligence/src/membership.ts';
import type {TaskPublicationGate} from '../src/supervisor/kernel-intelligence-task.ts';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
const t1='2026-12-10T01:00:00.000Z',t2='2026-12-10T17:00:00.000Z',now=()=>new Date('2026-12-11T03:00:00.000Z');
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
function deps(at:string,title:string){
 return {now,products:async()=>{const r=fixtureWithChatGPT();r.checkedAt=at;if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title=title;return r;},membership:async():Promise<MembershipSnapshot>=>({schema:1,checkedAt:at,sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: $20 per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))})};
}
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-gated-daily-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('pre-collected daily observations do not write before a rejecting host gate',()=>fixture(async root=>{
 const dest=join(root,'daily'),observations=await collectDailyObservations(deps(t1,'Original'));
 const gate:TaskPublicationGate=async()=>{throw Error('revoked fixture gate');};
 await assert.rejects(publishDailyObservations({root:dest,publishInbox:true,gate},observations,now),/revoked fixture gate/);
 await assert.rejects(access(dest),/ENOENT/);
 assert.deepEqual(await readdir(root),[]);
}));
test('host publication reuses the CLI archives and writes report plus opted-in inbox while gate is held',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 const observations=await collectDailyObservations(deps(t2,'Changed fixture'));
 let entered=0;const gate:TaskPublicationGate=async commit=>{
  entered++;assert.equal((await readdir(join(root,'product-history'))).length,1);
  await assert.rejects(access(join(root,'inbox')),/ENOENT/);
  const result=await commit();
  assert.equal((await readdir(join(root,'product-history'))).length,2);
  assert.equal((await readdir(join(root,'membership-history'))).length,2);
  assert.equal((await readdir(join(root,'reports'))).length,2);
  assert.equal((await readLocalInbox(join(root,'inbox'))).length,1);
  return result;
 };
 const r=await publishDailyObservations({root,publishInbox:true,gate},observations,now);
 assert.equal(entered,1);assert.equal(r.status,'complete');assert.equal(r.candidateCount,1);assert.equal(r.inbox?.[0].status,'complete');
 assert.match(await readFile(r.output,'utf8'),/Changed fixture/);
}));
test('gate can refuse a second invocation, and inbox scope stays independent of report generation',()=>fixture(async root=>{
 const observations=await collectDailyObservations(deps(t1,'Original'));
 const gate:TaskPublicationGate=async commit=>{const r=await commit();await assert.rejects(commit(),/already entered/);return r;};
 const r=await publishDailyObservations({root,publishInbox:false,gate},observations,now);
 assert.equal(r.inbox,undefined);await assert.rejects(access(join(root,'inbox')),/ENOENT/);
 assert.equal((await readdir(join(root,'reports'))).length,1);
}));
test('gated publication respects existing busy task lock and preserves old receipts',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true},deps(t1,'Original'));
 const lock=join(root,'.daily-task.lock');await mkdir(lock);
 const gate:TaskPublicationGate=commit=>commit();
 await assert.rejects(publishDailyObservations({root,publishInbox:true,gate},await collectDailyObservations(deps(t2,'Changed')),now),/daily task busy/);
 await access(lock);assert.equal((await readdir(join(root,'product-history'))).length,1);
 assert.equal((await readdir(join(root,'reports'))).length,1);
}));
