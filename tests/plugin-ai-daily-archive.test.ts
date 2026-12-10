import { parseRelease,SOURCES } from '../plugins/ai-intelligence/src/releases.ts';
import { rawRelease } from './fixtures/ai-release-fixture.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,writeFile,readdir,mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { makeProductAttempt,attemptReport,appendProductAttempt,readProductHistory,validateProductAttempt } from '../plugins/ai-intelligence/src/product-history.ts';
import { buildDailyDigest,observationDay,renderDailyDigest } from '../plugins/ai-intelligence/src/daily-digest.ts';
import { MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot } from '../plugins/ai-intelligence/src/membership.ts';
const report=(at:string,title='Fixture ChatGPT update')=>{const r=fixtureWithChatGPT();r.checkedAt=at;if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title=title;return r;};
const t1='2026-12-10T01:00:00.000Z',t2='2026-12-10T17:00:00.000Z',t3='2026-12-11T02:00:00.000Z',t4='2026-12-12T02:00:00.000Z';
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-daily-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('archive distinguishes fresh success, failures and uncollected optional sources',()=>{
 const r=report(t1);r.sources[0].latest={ok:false,error:'HTTP 403'};
 const a=makeProductAttempt(r);assert.equal(a.states['codex.latest'],'error');assert.equal(a.states.models,'not-collected');
 assert.equal(attemptReport(a).sources[0].latest.ok,false);assert.equal(a.successes.releases[0].latest,undefined);
 const invalid=structuredClone(a);invalid.states['codex.latest']='ok';assert.throws(()=>validateProductAttempt(invalid),/evidence\/state mismatch/);
});
test('private history append is idempotent for identical final observation and rejects backwards or conflicting writes',()=>fixture(async root=>{
 const a=report(t1);assert.equal((await appendProductAttempt(root,a)).created,true);
 assert.equal((await appendProductAttempt(root,a)).created,false);
 await assert.rejects(appendProductAttempt(root,report(t1,'Different')),/must follow/);
 await appendProductAttempt(root,report(t2,'New evidence'));
 await assert.rejects(appendProductAttempt(root,a),/must follow/);
 assert.equal((await readProductHistory(root)).length,2);assert.equal((await readdir(root)).length,2);
}));
test('history busy or corrupt record fails closed and never clears another writer lock',()=>fixture(async root=>{
 await mkdir(join(root,'.lock'));await assert.rejects(appendProductAttempt(root,report(t1)),/busy/);
 assert.deepEqual(await readdir(root),['.lock']);await rm(join(root,'.lock'),{recursive:true});
 await writeFile(join(root,'attempt-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.json'),'{}');
 await assert.rejects(readProductHistory(root),/invalid product attempt/);
}));
test('daily digest groups by observation day, not source publication date, and excludes future attempts',()=>{
 const a=makeProductAttempt(report(t1)),b=makeProductAttempt(report(t2,'New evidence'));
 assert.equal(observationDay(t2),'2026-12-11');
 const first=buildDailyDigest('2026-12-10',[a,b]);assert.equal(first.productAttempts,1);assert.equal(first.candidates.length,0);
 const d=buildDailyDigest('2026-12-11',[a,b]);assert.equal(d.productAttempts,1);assert.equal(d.candidates.length,1);
 assert.equal(d.candidates[0].event.date,'2026-12-09');assert.equal(d.candidates[0].observedAt,t2);
 assert.equal(d.candidates[0].id,buildDailyDigest('2026-12-11',[a,b]).candidates[0].id);
});
test('failure, repeat and return to earlier evidence do not produce duplicate candidates',()=>{
 const a=report(t1),b=report(t2,'New evidence'),c=report(t3);c.chatgpt={ok:false,error:'HTTP 503'};
 const d=report(t4,'New evidence'),attempts=[a,b,c,d].map(makeProductAttempt);
 assert.equal(buildDailyDigest('2026-12-11',attempts).candidates.length,1);
 assert.equal(buildDailyDigest('2026-12-12',attempts).candidates.length,0);
 const empty=buildDailyDigest('2026-12-13',attempts);assert.equal(empty.productAttempts,0);assert.match(renderDailyDigest(empty),/当天没有采集记录/);
});
test('rolling disappearance and reappearance of an initial item do not emit a candidate',()=>{
 const a=report(t1),b=report(t2),c=report(t3);if(b.chatgpt?.ok)b.chatgpt.value.notes=[];
 assert.equal(buildDailyDigest('2026-12-11',[a,b,c].map(makeProductAttempt)).candidates.length,0);
});
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
function member(at:string,price:string):MembershipSnapshot{return {schema:1,checkedAt:at,sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: '+price+' per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))};}
test('membership transitions are deduplicated independently of product observations',()=>{
 const a=member(t1,'$20'),b=member(t2,'$25'),c=member(t3,'$20'),d=member(t4,'$25');
 const first=buildDailyDigest('2026-12-11',[],[a,b,c,d]);assert.equal(first.membershipAttempts,2);assert.equal(first.candidates.length,8);
 assert.equal(new Set(first.candidates.map(c=>c.id)).size,8);
 assert.equal(buildDailyDigest('2026-12-12',[],[a,b,c,d]).candidates.length,0);
 assert.match(renderDailyDigest(first),/会员政策/);
});
test('digest safely escapes upstream event text and rejects invalid days',()=>{
 const a=report(t1),b=report(t2,'<script>alert(1)</script>'),d=buildDailyDigest('2026-12-11',[a,b].map(makeProductAttempt));
 const html=renderDailyDigest(d);assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);assert.doesNotMatch(html,/<script>/);
 assert.throws(()=>buildDailyDigest('2026-02-30',[]),/invalid digest calendar day/);
});

test('ambiguous same-time membership snapshots cannot become later baselines',()=>{
 const a=member(t1,'$20'),b=member(t2,'$25'),c=member(t2,'$30'),d=member(t3,'$20');
 const digest=buildDailyDigest('2026-12-11',[],[a,b,c,d]);
 assert.equal(digest.membershipAttempts,3);assert.equal(digest.truncated,true);assert.equal(digest.candidates.length,0);
 assert.ok(digest.sources.every(s=>s.state==='unchanged'));
});

test('long official release fields remain canonical when truncated at whitespace',()=>{
 const s=SOURCES[0],r=report(t1);
 const raw=rawRelease(s,'v'+'x'.repeat(230),{name:null,body:'x'.repeat(699)+' '+'remaining text'});
 const parsed=parseRelease(raw,s)!;
 assert.equal(parsed.excerpt.length,699);assert.equal(parsed.title.length,200);
 r.sources[0].latest={ok:true,value:parsed};
 assert.deepEqual(attemptReport(makeProductAttempt(r)).sources[0].latest,r.sources[0].latest);
 const titled=parseRelease(rawRelease(s,'v2',{name:'x'.repeat(199)+' remaining title'}),s)!;
 assert.equal(titled.title.length,199);
});
