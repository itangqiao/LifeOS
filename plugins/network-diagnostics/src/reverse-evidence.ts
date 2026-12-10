import { isIP } from 'node:net';
import { open } from 'node:fs/promises';
import { publicIp,validateTraceTarget } from './public-ip.ts';
import { collectTraces,type TraceFamily,type TraceEvidence,type RouteTrace,type Hop } from './route-trace.ts';
import { interfaceAddresses,type NetworkReport,type Result } from './diagnostics.ts';
import { TRACE_TOOLS,type TraceTool } from './trace-tools.ts';

const MAX_BYTES=128*1024, WINDOW_MS=15*60*1000;
const invalid=()=>Error('Invalid route evidence');
export type RouteEvidence={schema:1;source:string;target:string;family:TraceFamily;sourceOnInterface:boolean;trace:TraceEvidence&{checkedAt:string}};
export type Comparison={tool:TraceTool;status:'matched'|'endpoint-mismatch'|'time-mismatch'|'tool-mismatch'|'measurement-incomplete';deltaSeconds:number|null;forward:TraceEvidence;reverse:RouteEvidence;localSourceEvidence:'interface'|'egress'|'declared';forwardTargetRtt:number|null;reverseTargetRtt:number|null};
function obj(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))throw invalid();return x as Record<string,unknown>;}
function metric(x:unknown,max:number,integer=false):number{if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>max||(integer&&!Number.isInteger(x)))throw invalid();return x;}
function address(x:unknown,family:TraceFamily):string{if(typeof x!=='string')throw invalid();return validateTraceTarget(x,family);}
function time(x:unknown):string{if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x)throw invalid();return x;}
function same(a:string|null|undefined,b:string):boolean{
 if(!a||isIP(a)!==isIP(b))return false;
 return isIP(a)===6?new URL('http://['+a+']/').hostname===new URL('http://['+b+']/').hostname:a===b;
}
function nullable(x:unknown,max:number):number|null{return x===null?null:metric(x,max);}
function parseHop(x:unknown):Hop{
 const h=obj(x),ttl=metric(h.ttl,20,true),sent=metric(h.sent,3,true);
 if(ttl<1)throw invalid();
 if(h.ip!==null&&(typeof h.ip!=='string'||!isIP(h.ip)||h.ip.includes('%')))throw invalid();
 const loss=nullable(h.loss,100),averageMs=nullable(h.averageMs,120000),bestMs=nullable(h.bestMs,120000),worstMs=nullable(h.worstMs,120000),stdevMs=nullable(h.stdevMs,120000);
 if((sent===0&&loss!==null)||(sent>0&&loss===null))throw invalid();
 if((sent===0||loss===100||h.ip===null)&&[averageMs,bestMs,worstMs,stdevMs].some(v=>v!==null))throw invalid();
 if(averageMs!==null&&bestMs!==null&&worstMs!==null&&(bestMs>averageMs||averageMs>worstMs))throw invalid();
 return {ttl,ip:h.ip as string|null,sent,loss,averageMs,bestMs,worstMs,stdevMs};
}
function parseResult(x:unknown):Result<RouteTrace>{
 const r=obj(x),elapsedMs=metric(r.elapsedMs,120000);
 if(r.status==='failed'||r.status==='unavailable'){
  if(typeof r.reason!=='string'||! /^[A-Z][A-Z0-9_]{0,49}$/.test(r.reason))throw invalid();
  return {status:r.status,reason:r.reason,elapsedMs};
 }
 if(r.status!=='ok')throw invalid();
 const v=obj(r.value);
 if(v.destination!=='replied'&&v.destination!=='unreachable'&&v.destination!=='max_hops'&&v.destination!=='unconfirmed')throw invalid();
 if(!Array.isArray(v.hops)||v.hops.length>160)throw invalid();
 return {status:'ok',elapsedMs,value:{destination:v.destination,hops:v.hops.map(parseHop)}};
}
/** Normalize only the known fields; imported evidence is operator-supplied, not signed. */
export function parseRouteEvidence(raw:unknown):RouteEvidence{
 const e=obj(raw),family=e.family;
 if(e.schema!==1||(family!==4&&family!==6)||typeof e.sourceOnInterface!=='boolean')throw invalid();
 const source=address(e.source,family),target=address(e.target,family);
 if(same(source,target))throw invalid();
 const t=obj(e.trace);
 if(t.family!==family||typeof t.tool!=='string'||!TRACE_TOOLS.includes(t.tool as TraceTool)||typeof t.target!=='string'||!same(t.target,target))throw invalid();
 return {schema:1,source,target,family,sourceOnInterface:e.sourceOnInterface,trace:{tool:t.tool as TraceTool,family,target,checkedAt:time(t.checkedAt),result:parseResult(t.result)}};
}
export async function readRouteEvidence(path:string):Promise<RouteEvidence>{
 const handle=await open(path,'r');
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||stat.size>MAX_BYTES)throw invalid();
  const buf=Buffer.alloc(MAX_BYTES+1);let offset=0;
  while(offset<buf.length){const {bytesRead}=await handle.read(buf,offset,buf.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
  if(offset>MAX_BYTES)throw invalid();
  return parseRouteEvidence(JSON.parse(buf.subarray(0,offset).toString('utf8')));
 }finally{await handle.close();}
}
export async function captureRouteEvidence(tool:TraceTool,source:string,target:string,family:TraceFamily,collect=collectTraces,interfaces=interfaceAddresses):Promise<RouteEvidence>{
 address(source,family);address(target,family);if(same(source,target))throw invalid();
 const sourceOnInterface=interfaces().some(i=>!i.internal&&same(i.address,source));
 const [trace]=await collect(tool,family,undefined,target);
 if(!trace)throw invalid();
 return parseRouteEvidence({schema:1,source,target,family,sourceOnInterface,trace});
}
function targetRtt(trace:TraceEvidence):number|null{
 if(trace.result.status!=='ok'||trace.result.value.destination!=='replied')return null;
 const replies=trace.result.value.hops.filter(h=>same(h.ip,trace.target)&&h.sent>0&&h.loss!==null&&h.loss<100&&h.averageMs!==null);
 return replies.length===1?replies[0].averageMs:null;
}
export function compareRoutes(report:NetworkReport,source:string,reverse:RouteEvidence):Comparison[]{
 if(!publicIp(source))throw invalid();
 const localSourceEvidence=report.interfaces.some(i=>!i.internal&&same(i.address,source))?'interface':
  report.quality?.some(q=>q.label==='IPv'+reverse.family+' 直连'&&q.result.status==='ok'&&same(q.result.value.observed?.ip,source))?'egress':'declared';
 return (report.traces??[]).map(forward=>{
  const delta=forward.checkedAt?Math.abs(Date.parse(forward.checkedAt)-Date.parse(reverse.trace.checkedAt)):NaN;
  const deltaSeconds=Number.isFinite(delta)?Math.round(delta/1000):null;
  const status:Comparison['status']=forward.family!==reverse.family||!same(forward.target,reverse.source)||!same(source,reverse.target)?'endpoint-mismatch':
   !Number.isFinite(delta)||delta>WINDOW_MS?'time-mismatch':
   forward.tool!==reverse.trace.tool?'tool-mismatch':
   forward.result.status!=='ok'||reverse.trace.result.status!=='ok'?'measurement-incomplete':'matched';
  return {tool:forward.tool,status,deltaSeconds,forward,reverse,localSourceEvidence,forwardTargetRtt:targetRtt(forward),reverseTargetRtt:targetRtt(reverse.trace)};
 });
}
