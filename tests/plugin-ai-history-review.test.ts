import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readdir,readFile,writeFile,symlink,access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { makeProductAttempt } from '../plugins/ai-intelligence/src/product-history.ts';
import { buildDailyDigest } from '../plugins/ai-intelligence/src/daily-digest.ts';
import { acknowledgeCandidate,reviewDigest } from '../plugins/ai-intelligence/src/review-ledger.ts';
import { historyIndex,renderHistoryIndex } from '../plugins/ai-intelligence/src/history-index.ts';
const t1='2026-12-10T01:00:00.000Z',t2='2026-12-10T17:00:00.000Z';
const a=()=>{const r=fixtureWithChatGPT();r.checkedAt=t1;return r;};
const b=()=>{const r=fixtureWithChatGPT();r.checkedAt=t2;if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title='Fixture new evidence';return r;};
const digest=()=>buildDailyDigest('2026-12-11',[a(),b()].map(makeProductAttempt));
const now=()=>new Date('2026-12-11T02:00:00.000Z');
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-review-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('review ledger reads pending candidates without creating a missing directory',()=>fixture(async root=>{
 const d=digest(),path=join(root,'ledger');assert.equal(d.candidates.length,1);
 assert.equal((await reviewDigest(path,d))[0].state,'pending');await assert.rejects(access(path),/ENOENT/);
}));
test('manual review is idempotent and remains distinct from notification delivery',()=>fixture(async root=>{
 const d=digest(),id=d.candidates[0].id,first=await acknowledgeCandidate(root,d,id,now);
 assert.equal(first.created,true);assert.equal(first.receipt.reviewedAt,now().toISOString());
 const old=await readFile(join(root,id+'.json'),'utf8');
 assert.equal((await acknowledgeCandidate(root,d,id,()=>new Date('2026-12-12T02:00:00Z'))).created,false);
 assert.equal(await readFile(join(root,id+'.json'),'utf8'),old);
 assert.equal((await reviewDigest(root,d))[0].state,'reviewed');assert.equal((await readdir(root)).length,1);
}));
test('reject unknown IDs and review timestamps before observation',()=>fixture(async root=>{
 const d=digest();await assert.rejects(acknowledgeCandidate(root,d,'a'.repeat(64),now),/not found/);
 await assert.rejects(acknowledgeCandidate(root,d,'../x',now),/invalid candidate ID/);
 await assert.rejects(acknowledgeCandidate(root,d,d.candidates[0].id,()=>new Date(t1)),/predates/);assert.deepEqual(await readdir(root),[]);
}));
test('corrupt or symbolic receipts fail closed',()=>fixture(async root=>{
 const d=digest(),id=d.candidates[0].id,path=join(root,id+'.json');
 await writeFile(path,'{}');await assert.rejects(reviewDigest(root,d),/invalid review receipt/);
 await rm(path);const target=join(root,'target');await writeFile(target,'{}');await symlink(target,path);
 await assert.rejects(acknowledgeCandidate(root,d,id,now),/unsafe review receipt/);
}));
test('history index groups Beijing dates and distinguishes source failures from missing collection',()=>{
 const failed=b();failed.sources[0].latest={ok:false,error:'HTTP 403'};
 const rows=historyIndex([a(),failed].map(makeProductAttempt),[]);
 assert.equal(rows.length,2);assert.equal(rows[0].day,'2026-12-11');assert.equal(rows[0].productAttempts,1);
 assert.equal(rows[0].successes,4);assert.equal(rows[0].failures,1);assert.equal(rows[0].notCollected,1);
 const html=renderHistoryIndex(rows);assert.match(html,/AI 情报历史档案/);assert.match(html,/2026-12-11/);assert.doesNotMatch(html,/<script>/);
 assert.match(renderHistoryIndex([]),/暂无采集记录/);
});
