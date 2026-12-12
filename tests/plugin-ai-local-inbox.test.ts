import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readdir,readFile,writeFile,access,mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { appendProductAttempt,makeProductAttempt } from '../plugins/ai-intelligence/src/product-history.ts';
import { buildDailyDigest,renderDailyDigest } from '../plugins/ai-intelligence/src/daily-digest.ts';
import { publishLocalInbox,readLocalInbox,renderLocalInbox } from '../plugins/ai-intelligence/src/local-inbox.ts';
import { loadHistoryDashboard,historyOptions,renderHistoryDashboard } from '../plugins/ai-intelligence/src/history-dashboard.ts';
const first=()=>{const r=fixtureWithChatGPT();r.checkedAt='2026-12-10T01:00:00.000Z';return r;};
const second=()=>{const r=fixtureWithChatGPT();r.checkedAt='2026-12-10T17:00:00.000Z';if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title='New <script>fixture</script>';return r;};
const digest=()=>buildDailyDigest('2026-12-11',[first(),second()].map(makeProductAttempt));
const now=()=>new Date('2026-12-11T03:00:00.000Z');
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-inbox-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('local publication requires explicit confirmation and empty reads create no directory',()=>fixture(async root=>{
 const p=join(root,'inbox');assert.deepEqual(await readLocalInbox(p),[]);
 await assert.rejects(publishLocalInbox(p,digest(),false,now),/confirmation/);await assert.rejects(access(p),/ENOENT/);
}));
test('retry publishes exactly one durable local receipt and retains original publication time',()=>fixture(async root=>{
 const d=digest();assert.equal(d.candidates.length,1);
 assert.deepEqual(await publishLocalInbox(root,d,true,now),{published:1,existing:0});
 const name=d.candidates[0].id+'.json',before=await readFile(join(root,name),'utf8');
 assert.deepEqual(await publishLocalInbox(root,d,true,()=>new Date('2026-12-12T03:00:00.000Z')),{published:0,existing:1});
 assert.equal(await readFile(join(root,name),'utf8'),before);assert.deepEqual(await readdir(root),[name]);
 assert.equal((await readLocalInbox(root))[0].publishedAt,now().toISOString());
}));
test('identity conflict, invalid chronology and busy lock fail closed',()=>fixture(async root=>{
 const d=digest();await publishLocalInbox(root,d,true,now);
 const changed=structuredClone(d);changed.candidates[0].event.title='conflict';
 await assert.rejects(publishLocalInbox(root,changed,true,now),/identity conflict/);
 await assert.rejects(publishLocalInbox(root,d,true,()=>new Date('2026-12-10T00:00:00.000Z')),/predates/);
 await mkdir(join(root,'.lock'));await assert.rejects(readLocalInbox(root),/busy/);await access(join(root,'.lock'));
}));
test('corrupt receipts cannot appear as delivered and report escapes upstream text',()=>fixture(async root=>{
 const d=digest();await publishLocalInbox(root,d,true,now);
 const html=renderLocalInbox(await readLocalInbox(root));assert.match(html,/本地情报收件箱/);assert.match(html,/&lt;script&gt;fixture&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>/);
 await writeFile(join(root,d.candidates[0].id+'.json'),'{}');await assert.rejects(readLocalInbox(root),/invalid inbox receipt/);
}));
test('unified history view independently shows local publication and unreviewed state',()=>fixture(async root=>{
 const p=join(root,'products'),i=join(root,'inbox'),l=join(root,'ledger');await appendProductAttempt(p,first());await appendProductAttempt(p,second());
 await publishLocalInbox(i,digest(),true,now);
 assert.deepEqual(historyOptions(['--local-inbox',i]),{inbox:i});
 const view=await loadHistoryDashboard({products:p,inbox:i,ledger:l});assert.ok(view);assert.equal(view.inbox?.length,1);assert.equal(view.reviews?.[0].state,'pending');
 const html=renderHistoryDashboard(view);assert.match(html,/已写入本地收件箱 1 条/);assert.match(html,/待人工确认/);await assert.rejects(access(l),/ENOENT/);
}));

test('historical dates expose bounded real candidate details without altering archives',()=>fixture(async root=>{
 const p=join(root,'products');await appendProductAttempt(p,first());await appendProductAttempt(p,second());
 const third=fixtureWithChatGPT();third.checkedAt='2026-12-12T01:00:00.000Z';
 if(third.chatgpt?.ok)third.chatgpt.value.notes[0].title='Third fixture';
 await appendProductAttempt(p,third);
 const view=await loadHistoryDashboard({products:p});assert.ok(view);
 assert.equal(view.latest?.day,'2026-12-12');
 assert.equal(view.archive?.[0].digest.day,'2026-12-11');
 assert.equal(view.archive?.[0].totalCandidates,1);
 assert.equal(view.archive?.[0].reviews[0].state,'pending');
 const html=renderHistoryDashboard(view);assert.match(html,/2026-12-11 · 候选 1 条/);
 assert.match(html,/New &lt;script&gt;fixture&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>/);
}));

test('standalone digest includes the category filter styles',()=>{
 const html=renderDailyDigest(digest());assert.match(html,/#intel-filter-chatgpt:checked/);
 assert.match(html,/name="intelligence-topic"/);assert.match(html,/data-category="chatgpt"/);
});
