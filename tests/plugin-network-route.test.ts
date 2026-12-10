import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceArgs,parseRouteTrace,collectTraces,TRACE_TARGETS } from '../plugins/network-diagnostics/src/route-trace.ts';
const mtr=(hubs:unknown[])=>JSON.stringify({report:{mtr:{dst:TRACE_TARGETS[4],tests:3},hubs}});
const mtrHop={count:1,host:'192.0.2.1','Loss%':0,Snt:3,Avg:10,Best:8,Wrst:12,StDev:2};
const next=(stats:unknown[],path_end:unknown=null,end_reason='completed')=>JSON.stringify({schema_version:1,resolved_ip:TRACE_TARGETS[6],protocol:'icmp',effective_parameters:{max_per_hop:3,max_hops:20,data_provider:'disable-geoip',rdns:false},end_reason,stats,path_end});
const nextHop={ttl:1,ip:'2001:db8::1',snt:3,loss_percent:0,avg_ms:0,best_ms:0,wrst_ms:0,stdev_ms:0};
test('route commands constrain target, hop count, cycles and metadata',()=>{
 const n=traceArgs('nexttrace',6),m=traceArgs('mtr',4);
 assert.equal(n.at(-1),TRACE_TARGETS[6]);assert.ok(n.includes('disable-geoip'));assert.ok(n.includes('--no-rdns'));assert.ok(n.includes('-r'));
 assert.equal(m.at(-1),TRACE_TARGETS[4]);assert.ok(m.includes('--no-dns'));assert.ok(m.includes('--json'));assert.equal(m[m.indexOf('--report-cycles')+1],'3');
 assert.throws(()=>traceArgs('mtr',5 as 4));assert.throws(()=>traceArgs('other' as 'mtr',4));
});
test('MTR reports unknown hops without fabricated latency, only confirms target reply',()=>{
 const rows=[mtrHop,{...mtrHop,count:2,host:'???','Loss%':100,Avg:0},{...mtrHop,count:3,host:TRACE_TARGETS[4]}];
 const r=parseRouteTrace('mtr',4,mtr(rows));assert.equal(r.destination,'replied');assert.equal(r.hops[1].averageMs,null);assert.equal(r.hops[1].loss,100);assert.equal(r.hops[0].averageMs,10);
 assert.equal(parseRouteTrace('mtr',4,mtr(rows.slice(0,2))).destination,'unconfirmed');
 assert.throws(()=>parseRouteTrace('mtr',4,mtr([{...mtrHop,'Loss%':101}])));
 assert.throws(()=>parseRouteTrace('mtr',4,mtr([{...mtrHop,count:21}])));
});
test('NextTrace preserves real zero RTT and independent path conclusion; rejects wrong contract',()=>{
 const r=parseRouteTrace('nexttrace',6,next([nextHop],{hop:20,reason:'max_hops'}));assert.equal(r.destination,'max_hops');assert.equal(r.hops[0].averageMs,0);
 assert.equal(parseRouteTrace('nexttrace',6,next([])).destination,'unconfirmed');
 assert.equal(parseRouteTrace('nexttrace',6,next([nextHop],{hop:2,reason:'unreachable'})).destination,'unreachable');
 assert.throws(()=>parseRouteTrace('nexttrace',6,next([nextHop],null,'error')));
 assert.throws(()=>parseRouteTrace('nexttrace',6,next([nextHop]).replace('"schema_version":1','"schema_version":2')));
 assert.throws(()=>parseRouteTrace('nexttrace',6,next([{...nextHop,ip:'<script>'}])));
});
test('explicit trace mode executes at most two tools sequentially and preserves failure',async()=>{
 let active=0,peak=0;const calls:string[]=[];
 const r=await collectTraces('both',4,async(tool,family)=>{
  calls.push(tool+family);active++;peak=Math.max(peak,active);await Promise.resolve();active--;
  return {status:'unavailable',reason:'ENOENT',elapsedMs:0};
 });
 assert.deepEqual(calls,['nexttrace4','mtr4']);assert.equal(peak,1);assert.ok(r.every(x=>x.result.status==='unavailable'));
});
