import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
import {makeProductAttempt} from '../plugins/ai-intelligence/src/product-history.ts';
import {buildIntelligenceProductView,officialLinks} from '../plugins/ai-intelligence/src/product-workspace.ts';
test('native history selects a real observation day and distinguishes first observation from changes',()=>{
 const a=fixtureWithChatGPT(),b=fixtureWithChatGPT();a.checkedAt='2026-12-10T01:00:00.000Z';b.checkedAt='2026-12-10T17:00:00.000Z';
 if(b.chatgpt?.ok)b.chatgpt.value.notes[0].title='Updated fixture';
 const rows=[a,b].map(makeProductAttempt),now=new Date('2026-12-12T01:00:00.000Z');
 const first=buildIntelligenceProductView(rows,[],'2026-12-10',now);assert.equal(first.digest.candidates.length,0);assert.ok(first.facts.some(x=>x.title==='Fixture ChatGPT update'));
 const second=buildIntelligenceProductView(rows,[],'2026-12-11',now);assert.equal(second.digest.candidates.length,1);assert.equal(second.digest.candidates[0].event.title,'Updated fixture');assert.equal(second.days.length,2);assert.match(second.digest.candidates[0].links[0].url,/help\.openai\.com/);
 const empty=buildIntelligenceProductView(rows,[],'2026-12-12',now);assert.equal(empty.facts.length,0);assert.equal(empty.digest.productAttempts,0);
 assert.throws(()=>buildIntelligenceProductView(rows,[],'2026-12-13',now),/future/);assert.throws(()=>buildIntelligenceProductView(rows,[],'../../etc',now),/invalid/);
 assert.equal(officialLinks('会员政策').length,4);
});
test('failed latest observation remains failure and never displays stale evidence as current',()=>{
 const a=fixtureWithChatGPT(),b=fixtureWithChatGPT();a.checkedAt='2026-12-10T01:00:00.000Z';b.checkedAt='2026-12-10T02:00:00.000Z';b.chatgpt={ok:false,error:'HTTP 403'};
 const v=buildIntelligenceProductView([a,b].map(makeProductAttempt),[],'2026-12-10',new Date('2026-12-12T01:00:00.000Z'));
 assert.equal(v.facts.some(f=>f.source==='ChatGPT'),false);assert.equal(v.digest.sources.find(s=>s.source==='ChatGPT')?.state,'unavailable');
});
