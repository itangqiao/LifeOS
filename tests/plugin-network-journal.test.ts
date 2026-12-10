import { test } from 'node:test';
import assert from 'node:assert/strict';
import { journalEvents,replayJournal } from '../plugins/network-diagnostics/src/monitor-journal.ts';
import type { HistorySnapshot } from '../plugins/network-diagnostics/src/history.ts';
const snapshot=(day:number,profile='home',state:'opened'|'recovered'='opened'):HistorySnapshot=>({schema:1,profile,checkedAt:new Date(Date.UTC(2026,0,day)).toISOString(),points:[],egress:[],routes:[],monitor:{config:'a'.repeat(64),active:[],reset:false,transitions:[{kind:'latency-increase',key:'target / path',state,baseline:100,observed:state==='opened'?220:120}]}});
test('journal uses stable identifiers and replays same transitions without duplicates',()=>{
 const a=snapshot(1),b=snapshot(2,'home','recovered'),other=snapshot(1,'other');
 const events=replayJournal([b,a,a,other],'home');
 assert.equal(events.length,2);assert.deepEqual(events.map(e=>e.state),['opened','recovered']);
 assert.equal(events[0].id,journalEvents(a)[0].id);assert.notEqual(events[0].id,events[1].id);
 assert.notEqual(journalEvents(a)[0].id,journalEvents(other)[0].id);
 assert.deepEqual(replayJournal([a,b],'home',b.checkedAt),[events[1]]);
 assert.throws(()=>replayJournal([a],'home','bad'));
});
