import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicIp,validateTraceTarget } from '../plugins/network-diagnostics/src/public-ip.ts';
import { parseOrigin,collectAsnEvidence,lookupOrigin } from '../plugins/network-diagnostics/src/asn-evidence.ts';
import { traceArgs,parseRouteTrace } from '../plugins/network-diagnostics/src/route-trace.ts';
import type { NetworkReport } from '../plugins/network-diagnostics/src/diagnostics.ts';
const origin=(prefix:string,asns:unknown[])=>({status:'ok',data:{prefix,asns}});
test('conservative public candidates reject private, mapped, documentation and invalid addresses',()=>{
 for(const ip of ['10.1.1.1','100.64.0.1','127.0.0.1','169.254.1.2','192.168.0.1','192.0.2.1','198.18.0.1','224.0.0.1','::1','::ffff:1.1.1.1','fc00::1','fe80::1','2001:db8::1','3fff::1','host.example'])assert.equal(publicIp(ip),false,ip);
 assert.equal(publicIp('1.1.1.1'),true);assert.equal(publicIp('2606:4700:4700::1111'),true);
 assert.throws(()=>validateTraceTarget('1.1.1.1',6));assert.throws(()=>validateTraceTarget('10.1.1.1',4));
});
test('origin parser validates prefix coverage and preserves multiple ASNs',()=>{
 assert.deepEqual(parseOrigin(origin('1.1.1.0/24',['4809',4134,'4809']),'1.1.1.1'),{prefix:'1.1.1.0/24',asns:[4134,4809]});
 assert.deepEqual(parseOrigin(origin('2606:4700::/32',[13335]),'2606:4700:4700::1111').asns,[13335]);
 assert.throws(()=>parseOrigin(origin('8.8.8.0/24',[4809]),'1.1.1.1'));
 assert.throws(()=>parseOrigin(origin('1.1.1.0/24',[-1]),'1.1.1.1'));
});
test('lookup uses fixed endpoint and rejects private candidates before request',async()=>{
 let calls=0;const fetcher:typeof fetch=async(url,opts)=>{calls++;assert.equal(String(url),'https://stat.ripe.net/data/network-info/data.json?resource=1.1.1.1');assert.equal(opts?.redirect,'error');return new Response(JSON.stringify(origin('1.1.1.0/24',[4809])));};
 assert.equal((await lookupOrigin('10.1.1.1',fetcher)).status,'unavailable');assert.equal(calls,0);
 assert.equal((await lookupOrigin('1.1.1.1',fetcher)).status,'ok');assert.equal(calls,1);
});
test('ASN evidence respects opt-in, excludes private hops and never asserts grade or return path',async()=>{
 const hop=(ip:string,ttl:number)=>({ttl,ip,sent:3,loss:0,averageMs:1,bestMs:1,worstMs:1,stdevMs:0});
 const report={traces:[{tool:'mtr',family:4,target:'1.1.1.1',result:{status:'ok',value:{destination:'replied',hops:[hop('10.0.0.1',1),hop('1.1.1.1',2),hop('1.1.1.1',3)]},elapsedMs:1}}]} as NetworkReport;
 let calls=0;const lookup:typeof lookupOrigin=async ip=>{calls++;assert.equal(ip,'1.1.1.1');return {status:'ok',value:{prefix:'1.1.1.0/24',asns:[4809]},elapsedMs:1};};
 const off=await collectAsnEvidence(report,false,lookup);assert.equal(calls,0);assert.equal(off.eligible,1);
 const on=await collectAsnEvidence(report,true,lookup);assert.equal(calls,1);assert.deepEqual(on.paths[0].recognized,[4809]);assert.equal(on.paths[0].commercialGrade,'unconfirmed');assert.equal(on.paths[0].returnPath,'unconfirmed');
 assert.equal(on.paths[0].hops[0].source,'unconfirmed');
});
test('local custom target is pinned and parser verifies destination',()=>{
 const args=traceArgs('mtr',4,'8.8.8.8');assert.equal(args.at(-1),'8.8.8.8');
 assert.throws(()=>traceArgs('mtr',4,'-x'));assert.throws(()=>traceArgs('mtr',4,'192.168.1.1'));
 const raw=JSON.stringify({report:{mtr:{dst:'8.8.8.8',tests:3},hubs:[{count:1,host:'8.8.8.8',Snt:3,'Loss%':0,Avg:3,Best:2,Wrst:4,StDev:1}]}});
 assert.equal(parseRouteTrace('mtr',4,raw,'8.8.8.8').destination,'replied');
 assert.throws(()=>parseRouteTrace('mtr',4,raw));
});
