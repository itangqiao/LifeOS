import { readFile,writeFile } from 'node:fs/promises';
import { buildNetworkPackage } from '../src/report.ts';
import { analyzeHistory,type HistorySnapshot } from '../src/history.ts';
import { evaluateMonitor } from '../src/monitor.ts';
import { summarize } from '../src/quality-series.ts';
import type { NetworkReport,Result } from '../src/diagnostics.ts';
import type { CurlEvidence } from '../src/curl-evidence.ts';

const out=process.argv[2];if(!out?.endsWith('.lifeos-plugin'))throw Error('Expected output path');
const ok=<T>(value:T):Result<T>=>({status:'ok',value,elapsedMs:1});
const missing:Result<never>={status:'unavailable',reason:'FIXTURE_UNAVAILABLE',elapsedMs:0};
const fixture:NetworkReport={checkedAt:'2026-01-04T00:00:00.000Z',platform:'offline fixture',target:'www.cloudflare.com',
 interfaces:[{name:'<script>fixture</script>',family:4,address:'192.0.2.1',cidr:'192.0.2.1/24',internal:false}],dnsServers:['192.0.2.53'],comparisonServer:null,
 families:[{family:4,dns:ok(['192.0.2.1']),comparisonDns:missing,tls:ok({address:'192.0.2.1'}),gateway:ok([])},{family:6,dns:missing,comparisonDns:missing,tls:missing,gateway:missing}],
 proxyVariables:[],proxy:{connect:missing,tls:missing}};
const samples:Result<CurlEvidence>[]=[ok({httpStatus:200,connectMs:10,tlsMs:20,totalMs:220}),ok({httpStatus:200,connectMs:10,tlsMs:20,totalMs:220}),{status:'failed',reason:'FIXTURE_FAILURE',elapsedMs:1}];
fixture.series=[{target:'www.google.com',path:'IPv4 直连',samples,summary:summarize(samples)}];
const snap=(day:number,medianMs:number,successful:number):HistorySnapshot=>({schema:1,profile:'browser-fixture',checkedAt:new Date(Date.UTC(2026,0,day)).toISOString(),points:[{target:'www.google.com',path:'IPv4 直连',port:null,attempted:3,successful,failed:3-successful,unavailable:0,medianMs}],egress:[],routes:[]});
const prior=[snap(1,100,3),snap(2,100,3),snap(3,100,3)],current=snap(4,220,2);
fixture.history=analyzeHistory(prior,current);
fixture.history.monitor=evaluateMonitor(current,fixture.history,'a'.repeat(64));
fixture.traces=[{tool:'mtr',family:4,target:'1.1.1.1',result:ok({destination:'replied',hops:[{ttl:1,ip:'1.1.1.1',sent:3,loss:0,averageMs:12,bestMs:11,worstMs:13,stdevMs:1}]})}];
fixture.globalping={type:'ping',target:'1.1.1.1',locations:[{country:'HK',limit:1}],id:'fixture123',expected:1,state:'finished',reason:null,probes:[{country:'HK',city:'Hong Kong',network:'Fixture ISP',asn:64500,status:'finished',failureSource:null,address:'1.1.1.1',stats:{sent:3,received:3,loss:0,min:10,avg:12,max:14},hops:[]}]};
const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
await writeFile(out,JSON.stringify(buildNetworkPackage(fixture,manifest)),{flag:'wx',mode:0o600});
