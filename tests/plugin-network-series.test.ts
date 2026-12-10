import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curlArgs,QUALITY_TARGETS,type Path,type QualityTarget,type CurlEvidence } from '../plugins/network-diagnostics/src/curl-evidence.ts';
import { collectSeries,summarize,validateSampleCount } from '../plugins/network-diagnostics/src/quality-series.ts';
import { inspectTraceTools,parseToolVersion } from '../plugins/network-diagnostics/src/trace-tools.ts';
import type { Result } from '../plugins/network-diagnostics/src/diagnostics.ts';
const ok=(totalMs:number):Result<CurlEvidence>=>({status:'ok',elapsedMs:totalMs,value:{httpStatus:200,connectMs:1,tlsMs:2,totalMs}});
const failed:Result<CurlEvidence>={status:'failed',reason:'CURL_EXIT_7',elapsedMs:1};
const unavailable:Result<CurlEvidence>={status:'unavailable',reason:'ENOENT',elapsedMs:0};
test('series metrics distinguish failures and unavailable; no invented timings',()=>{
 assert.deepEqual(summarize([ok(20),ok(10),failed,unavailable]),{attempted:4,successful:2,failed:1,unavailable:1,successRate:66.7,minMs:10,medianMs:15,maxMs:20,spreadMs:10});
 assert.equal(summarize([unavailable]).successRate,null);
 assert.equal(summarize([failed]).medianMs,null);
 assert.equal(summarize([ok(20)]).spreadMs,null);
 for(const n of [0,1,6,2.5,NaN])assert.throws(()=>validateSampleCount(n));
});
test('series uses fixed targets and explicit paths, finite batches with at most four concurrent probes',async()=>{
 let active=0,peak=0;const calls:{path:Path;target:QualityTarget|undefined}[]=[];
 const measure=async(path:Path,egress:boolean,target?:QualityTarget):Promise<Result<CurlEvidence>>=>{
  assert.equal(egress,false);calls.push({path,target});active++;peak=Math.max(peak,active);
  await Promise.resolve();active--;return ok(10);
 };
 const rows=await collectSeries(3,7890,7891,measure);
 assert.equal(rows.length,12);assert.equal(calls.length,36);assert.equal(peak,4);
 assert.deepEqual([...new Set(calls.map(c=>c.target))],[...QUALITY_TARGETS]);
 assert.ok(rows.every(r=>r.samples.length===3&&r.summary.successRate===100));
 calls.length=0;await collectSeries(2,undefined,undefined,measure);assert.equal(calls.length,12);
 assert.ok(calls.every(c=>c.path.kind==='family'));
});
test('curl multi-target arguments cannot become arbitrary destination or egress endpoint',()=>{
 const args=curlArgs({kind:'family',family:6},false,'github.com');
 assert.ok(args.includes('--ipv6'));assert.equal(args.at(-1),'https://github.com/');
 assert.throws(()=>curlArgs({kind:'family',family:4},true,'github.com'));
 assert.throws(()=>curlArgs({kind:'family',family:4},false,'example.invalid' as QualityTarget));
});
test('trace discovery retains only bounded versions and explicit tool failure evidence',async()=>{
 assert.equal(parseToolVersion('nexttrace','NextTrace v1.6.0\nprivate data'),'v1.6.0');
 assert.equal(parseToolVersion('mtr','mtr 0.96'),'0.96');
 assert.throws(()=>parseToolVersion('mtr','private host 1.2.3'));
 const rows=await inspectTraceTools(async tool=>tool==='mtr'?{status:'unavailable',reason:'ENOENT',elapsedMs:0}:{status:'ok',value:{version:'v1.6.0'},elapsedMs:1});
 assert.deepEqual(rows.map(x=>[x.tool,x.result.status]),[['nexttrace','ok'],['mtr','unavailable']]);
});
