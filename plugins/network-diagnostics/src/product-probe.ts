import {collectNetwork,validateProxyPort,type NetworkReport} from './diagnostics.ts';
import {collectQuality} from './curl-evidence.ts';
import {collectSeries} from './quality-series.ts';
import {collectTraces,type TraceMode,type TraceFamily} from './route-trace.ts';
import {collectGlobalping,parseLocations} from './globalping.ts';
import {collectAsnEvidence} from './asn-evidence.ts';

export type ProductRequest =
 | {kind:'basic'}
 | {kind:'proxy';protocol:'http'|'socks5h';port:number}
 | {kind:'route';tool:TraceMode;family:TraceFamily;remote:boolean;asn:boolean};
export type ProductStage = 'local'|'egress'|'samples'|'trace'|'remote'|'asn';
export type StageEvent = {stage:ProductStage;state:'running'|'completed'|'failed';at:string};
export type ProductResult = {request:ProductRequest;report:NetworkReport|null;events:StageEvent[];state:'completed'|'partial'|'failed'|'cancelled'};
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
/** Only fixed manual operations. The trusted host must separately authorize the exact request,
 * check plugin activation and own concurrency, receipts and private delivery. No HTTP handler here. */
export function parseProductRequest(raw:unknown):ProductRequest {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('INVALID_NETWORK_REQUEST');
 const x=raw as Record<string,unknown>;
 if(x.kind==='basic'&&exact(x,['kind']))return {kind:'basic'};
 if(x.kind==='proxy'&&exact(x,['kind','protocol','port'])&&(x.protocol==='http'||x.protocol==='socks5h')&&typeof x.port==='number')
  return {kind:'proxy',protocol:x.protocol,port:validateProxyPort(x.port)};
 if(x.kind==='route'&&exact(x,['kind','tool','family','remote','asn'])&&(x.tool==='mtr'||x.tool==='nexttrace'||x.tool==='both')&&(x.family===4||x.family===6)&&typeof x.remote==='boolean'&&typeof x.asn==='boolean')
  return {kind:'route',tool:x.tool,family:x.family,remote:x.remote,asn:x.asn};
 throw Error('INVALID_NETWORK_REQUEST');
}
const production={local:collectNetwork,egress:collectQuality,samples:collectSeries,trace:collectTraces,remote:collectGlobalping,asn:collectAsnEvidence};
export type ProductCollectors=typeof production;
/** Call only after host authorization. Completion refers to collector return, never to probe success.
 * Failed collectors keep earlier evidence. No writes, retries, arbitrary targets, or credentials. */
export async function collectProductNetwork(raw:unknown,onEvent:(event:StageEvent)=>void=()=>{},deps:ProductCollectors=production,shouldStop:()=>boolean|Promise<boolean>=()=>false):Promise<ProductResult>{
 const request=parseProductRequest(raw),events:StageEvent[]=[];
 let report:NetworkReport|null=null;
 let cancelled=false;
 async function stop(){if(cancelled)return true;cancelled=await shouldStop();return cancelled;}
 const cancelledResult=():ProductResult=>({request,report:null,events,state:'cancelled'});
 const emit=(stage:ProductStage,state:StageEvent['state'])=>{const event={stage,state,at:new Date().toISOString()};events.push(event);onEvent({...event});};
 async function step<T>(stage:ProductStage,work:()=>Promise<T>):Promise<T|undefined>{
  if(await stop())return undefined;
  emit(stage,'running');
  if(await stop())return undefined;
  let value:T;
  try{value=await work();}catch{emit(stage,'failed');return undefined;}
  emit(stage,'completed');
  if(await stop())return undefined;
  return value;
 }
 const http=request.kind==='proxy'&&request.protocol==='http'?request.port:undefined;
 const socks=request.kind==='proxy'&&request.protocol==='socks5h'?request.port:undefined;
 const local=await step('local',()=>deps.local(http));
 if(await stop())return cancelledResult();
 if(!local)return {request,report,events,state:'failed'};
 report=local;
 const quality=await step('egress',()=>deps.egress(local,{egress:true,httpPort:http,socksPort:socks}));
 if(quality)local.quality=quality;
 if(request.kind==='proxy'){
  const series=await step('samples',()=>deps.samples(2,http,socks));if(series)local.series=series;
 }
 if(request.kind==='route'){
  const traces=await step('trace',()=>deps.trace(request.tool,request.family));if(traces)local.traces=traces;
  if(request.remote){const remote=await step('remote',()=>deps.remote({type:'traceroute',locations:parseLocations('HK,SG,JP')}));if(remote)local.globalping=remote;}
  if(local.traces||local.globalping){const asn=await step('asn',()=>deps.asn(local,request.asn));if(asn)local.asn=asn;}
 }
 if(await stop())return cancelledResult();
 return {request,report,events,state:events.some(e=>e.state==='failed')?'partial':'completed'};
}
