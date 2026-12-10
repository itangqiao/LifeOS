import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLocations,buildMeasurement,parseMeasurement,collectGlobalping,type GlobalpingOptions } from '../plugins/network-diagnostics/src/globalping.ts';
const options:GlobalpingOptions={type:'ping',locations:parseLocations('HK,SG+AS13335,JP')};
const probe={probe:{country:'HK',city:'Hong Kong',network:'fixture',asn:64500,resolvers:['private']},result:{status:'finished',resolvedAddress:'1.1.1.1',rawOutput:'private',stats:{total:3,rcv:2,loss:33.3,min:10,avg:15,max:20}}};
const measurement=(status:string,results:unknown[],type='ping')=>({id:'fixture123',type,target:'1.1.1.1',status,results});
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
const pause=async()=>{};
test('Globalping permits only bounded explicit selectors and fixed public target',()=>{
 assert.deepEqual(options.locations,[{country:'HK',limit:1},{country:'SG',asn:13335,limit:1},{country:'JP',limit:1}]);
 assert.deepEqual(parseLocations('SG+Cloudflare'),[{country:'SG',network:'Cloudflare',limit:1}]);
 for(const x of ['','HK,HK','HK,SG,JP,US','HK+AS4294967296','https://host','SG+<script>'])assert.throws(()=>parseLocations(x));
 const p=buildMeasurement(options);assert.equal(p.target,'1.1.1.1');assert.equal('limit' in p,false);assert.equal('ipVersion' in p.measurementOptions,false);assert.equal(p.locations.reduce((n,l)=>n+l.limit,0),3);assert.equal(p.measurementOptions.packets,3);
});
test('Globalping normalizes per-probe statistics, preserves offline and excludes private payload',()=>{
 const r=parseMeasurement(measurement('finished',[probe,{...probe,result:{status:'offline'}},{...probe,result:{...probe.result,stats:{total:-1}}}]),'fixture123',options,3);
 assert.equal(r.probes[0].stats?.received,2);assert.equal(r.probes[1].status,'offline');assert.equal(r.probes[2].status,'invalid');
 assert.doesNotMatch(JSON.stringify(r),/private/);
 assert.throws(()=>parseMeasurement(measurement('finished',[probe]),'other123',options,3));
});
test('Globalping MTR and traceroute keep per-hop evidence without inferring missing metrics',()=>{
 const hop={resolvedAddress:'192.0.2.1',asn:[64500],timings:[{rtt:12}],stats:{total:3,rcv:1,loss:66.7,min:12,avg:12,max:12}};
 const p={...probe,result:{status:'finished',hops:[hop]}};
 const m=parseMeasurement(measurement('finished',[p],'mtr'),'fixture123',{...options,type:'mtr'},3).probes[0];
 assert.equal(m.hops[0].stats?.loss,66.7);assert.deepEqual(m.hops[0].asn,[64500]);
 const t=parseMeasurement(measurement('finished',[p],'traceroute'),'fixture123',{...options,type:'traceroute'},3).probes[0];
 assert.equal(t.hops[0].stats,null);assert.deepEqual(t.hops[0].rtts,[12]);
});
test('Globalping creates once, polls fixed origin, retains partial result on quota failure',async()=>{
 const calls:string[]=[];const fetcher:typeof fetch=async(input,init)=>{
  calls.push(String(input));assert.equal(init?.redirect,'error');assert.ok(init?.signal);
  if(calls.length===1){assert.equal(init?.method,'POST');return json({id:'fixture123',probesCount:3},202);}
  if(calls.length===2)return json(measurement('in-progress',[probe]));
  return json({},429);
 };
 const report=await collectGlobalping(options,fetcher,pause);assert.equal(report.state,'partial');assert.equal(report.reason,'HTTP_429');assert.equal(report.probes.length,1);
 assert.deepEqual(calls,['https://api.globalping.io/v1/measurements','https://api.globalping.io/v1/measurements/fixture123','https://api.globalping.io/v1/measurements/fixture123']);
});
test('Globalping rejects invalid IDs, limits polling and classifies incomplete terminal results',async()=>{
 let calls=0;
 const invalid=await collectGlobalping(options,async()=>{calls++;return json({id:'../bad',probesCount:3});},pause);
 assert.equal(invalid.reason,'INVALID_MEASUREMENT_ID');assert.equal(calls,1);
 calls=0;
 const timeout=await collectGlobalping(options,async()=>++calls===1?json({id:'fixture123',probesCount:3}):json(measurement('in-progress',[probe])),pause);
 assert.equal(calls,16);assert.equal(timeout.reason,'POLL_TIMEOUT');assert.equal(timeout.probes.length,1);
 calls=0;
 const done=await collectGlobalping(options,async()=>++calls===1?json({id:'fixture123',probesCount:1}):json(measurement('finished',[probe])),pause);
 assert.equal(done.state,'finished');assert.equal(done.reason,null);
});

test('Globalping per-location caps constrain actual accepted probe count',async()=>{
 const single={type:'ping' as const,locations:parseLocations('SG')};let calls=0;
 const result=await collectGlobalping(single,async(_url,init)=>{calls++;const body=JSON.parse(String(init?.body));assert.deepEqual(body,{type:'ping',target:'1.1.1.1',locations:[{country:'SG',limit:1}],inProgressUpdates:false,measurementOptions:{protocol:'ICMP',packets:3}});return json({id:'fixture123',probesCount:2},202);},pause);
 assert.equal(calls,1);assert.equal(result.reason,'INVALID_METRIC');assert.equal(result.state,'partial');
});
