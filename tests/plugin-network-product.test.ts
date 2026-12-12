import test from 'node:test';
import assert from 'node:assert/strict';
import {parseProductRequest,collectProductNetwork,type ProductCollectors} from '../plugins/network-diagnostics/src/product-probe.ts';
import type {NetworkReport} from '../plugins/network-diagnostics/src/diagnostics.ts';
const unavailable={status:'unavailable',reason:'FIXTURE',elapsedMs:0} as const;
function fixture():NetworkReport{return {checkedAt:'2026-01-01T00:00:00.000Z',platform:'fixture',target:'www.cloudflare.com',interfaces:[],dnsServers:[],comparisonServer:null,families:[],proxyVariables:[],proxy:{connect:unavailable,tls:unavailable}};}
function deps():ProductCollectors{return {local:async()=>fixture(),egress:async()=>[],samples:async()=>[],trace:async()=>[],remote:async()=>{throw Error('unexpected');},asn:async()=>({checkedAt:'2026-01-01T00:00:00.000Z',lookupEnabled:false,eligible:0,queried:0,lookups:[],paths:[]})};}
test('fixed requests reject arbitrary targets, commands and invalid proxy ports',()=>{
 assert.deepEqual(parseProductRequest({kind:'basic'}),{kind:'basic'});
 for(const x of [{kind:'basic',target:'example.com'},{kind:'proxy',protocol:'http',port:0},{kind:'proxy',protocol:'http',port:'7890'},{kind:'route',tool:'shell',family:4,remote:false,asn:false},{kind:'route',tool:'mtr',family:4,remote:false,asn:false,target:'1.1.1.1'}])assert.throws(()=>parseProductRequest(x));
});
test('basic uses only local and egress and records actual order',async()=>{
 const calls:string[]=[];const d=deps();d.local=async()=>{calls.push('local');return fixture();};d.egress=async()=>{calls.push('egress');return [];};
 const r=await collectProductNetwork({kind:'basic'},()=>{},d);
 assert.deepEqual(calls,['local','egress']);assert.equal(r.state,'completed');assert.deepEqual(r.events.map(e=>[e.stage,e.state]),[['local','running'],['local','completed'],['egress','running'],['egress','completed']]);
});
test('proxy uses selected loopback protocol and retains evidence after failed sampling',async()=>{
 const d=deps();d.local=async(port)=>{assert.equal(port,undefined);return fixture();};d.egress=async(_report,options)=>{assert.equal(options.socksPort,7891);assert.equal(options.httpPort,undefined);return [];};d.samples=async(count,http,socks)=>{assert.deepEqual([count,http,socks],[2,undefined,7891]);throw Error('fixture');};
 const r=await collectProductNetwork({kind:'proxy',protocol:'socks5h',port:7891},()=>{},d);assert.equal(r.state,'partial');assert.deepEqual(r.report?.quality,[]);assert.equal(r.events.at(-1)?.state,'failed');
});
test('route avoids remote API and external ASN lookup absent consent',async()=>{
 const d=deps();d.trace=async(tool,family)=>{assert.deepEqual([tool,family],['mtr',6]);return [];};d.asn=async(_report,enabled)=>{assert.equal(enabled,false);return {checkedAt:'2026-01-01T00:00:00.000Z',lookupEnabled:false,eligible:0,queried:0,lookups:[],paths:[]};};
 const r=await collectProductNetwork({kind:'route',tool:'mtr',family:6,remote:false,asn:false},()=>{},d);assert.equal(r.state,'completed');assert.ok(!r.events.some(e=>e.stage==='remote'));
});
test('initial collection failure cannot produce report',async()=>{const d=deps();d.local=async()=>{throw Error('fixture');};const r=await collectProductNetwork({kind:'basic'},()=>{},d);assert.equal(r.report,null);assert.equal(r.state,'failed');});

test('host cancellation before first collector prevents all network access',async()=>{const d=deps();d.local=async()=>{assert.fail('collector must not start');};const r=await collectProductNetwork({kind:'basic'},()=>{},d,()=>true);assert.equal(r.state,'cancelled');assert.equal(r.report,null);assert.deepEqual(r.events,[]);});
test('cancellation after an active stage prevents further probes and report publication',async()=>{const d=deps();let stopped=false;d.local=async()=>{stopped=true;return fixture();};d.egress=async()=>{assert.fail('egress must not start');};const r=await collectProductNetwork({kind:'basic'},()=>{},d,async()=>stopped);assert.equal(r.state,'cancelled');assert.equal(r.report,null);assert.deepEqual(r.events.map(e=>[e.stage,e.state]),[['local','running'],['local','completed']]);});
test('cancellation after failure takes precedence over partial result',async()=>{const d=deps();let stopped=false;d.egress=async()=>{stopped=true;throw Error('fixture');};d.samples=async()=>{assert.fail('samples must not start');};const r=await collectProductNetwork({kind:'proxy',protocol:'http',port:7890},()=>{},d,()=>stopped);assert.equal(r.state,'cancelled');assert.equal(r.report,null);assert.equal(r.events.at(-1)?.state,'failed');});
