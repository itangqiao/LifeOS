import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { platform,tmpdir } from 'node:os';
import { mkdtemp,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { isIP } from 'node:net';
import type { Result } from './diagnostics.ts';
import { TRACE_TOOLS,type TraceTool } from './trace-tools.ts';
import { validateTraceTarget } from './public-ip.ts';

export const TRACE_TARGETS={4:'1.1.1.1',6:'2606:4700:4700::1111'} as const;
export type TraceFamily=4|6;
export type TraceMode=TraceTool|'both';
export type Hop={ttl:number;ip:string|null;sent:number;loss:number|null;averageMs:number|null;bestMs:number|null;worstMs:number|null;stdevMs:number|null};
export type RouteTrace={destination:'replied'|'unreachable'|'max_hops'|'unconfirmed';hops:Hop[]};
export type TraceEvidence={tool:TraceTool;family:TraceFamily;target:string;checkedAt?:string;result:Result<RouteTrace>};
const MAX_HOPS=20, COUNT=3, MAX_BYTES=256*1024;
const fail=(code:string)=>Object.assign(Error(code),{code});
const run=promisify(execFile);
type Obj=Record<string,unknown>;
function object(x:unknown):Obj{
 if(!x||typeof x!=='object'||Array.isArray(x))throw fail('INVALID_TRACE_SCHEMA');
 return x as Obj;
}
function bounded(x:unknown,min:number,max:number,integer=false):number{
 if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max||(integer&&!Number.isInteger(x)))throw fail('INVALID_TRACE_METRIC');
 return x;
}
function ip(x:unknown):string|null{
 if(x===undefined||x===null||x===''||x==='???'||x==='?')return null;
 if(typeof x!=='string'||!isIP(x)||x.includes('%'))throw fail('INVALID_HOP_IP');
 return x;
}
function sameIp(a:string|null,b:string):boolean{
 if(!a||isIP(a)!==isIP(b))return false;
 if(isIP(a)===4)return a===b;
 return new URL('http://['+a+']/').hostname===new URL('http://['+b+']/').hostname;
}
function hop(row:Obj,next:boolean):Hop{
 const ttl=bounded(row[next?'ttl':'count'],1,MAX_HOPS,true);
 const address=ip(row[next?'ip':'host']);
 const sent=bounded(row[next?'snt':'Snt'],0,COUNT,true);
 const loss=sent?bounded(row[next?'loss_percent':'Loss%'],0,100):null;
 const metric=(key:string)=>sent&&loss!==100&&address!==null?bounded(row[key],0,120000):null;
 return {ttl,ip:address,sent,loss,averageMs:metric(next?'avg_ms':'Avg'),bestMs:metric(next?'best_ms':'Best'),worstMs:metric(next?'wrst_ms':'Wrst'),stdevMs:metric(next?'stdev_ms':'StDev')};
}
export function traceArgs(tool:TraceTool,family:TraceFamily,address:string=TRACE_TARGETS[family]):string[]{
 if(!TRACE_TOOLS.includes(tool)||(family!==4&&family!==6))throw fail('INVALID_TRACE_OPTIONS');
 const target=validateTraceTarget(address,family),flag=family===4?'-4':'-6';
 return tool==='nexttrace'?[flag,'-r','--json','-q',String(COUNT),'--max-attempts',String(COUNT),'--max-hops',String(MAX_HOPS),'--parallel-requests','4','--timeout','1500','--no-rdns','--data-provider','disable-geoip','--no-color',target]:
 [flag,'--report','--json','--no-dns','--report-cycles',String(COUNT),'--max-ttl',String(MAX_HOPS),'--interval','1','--gracetime','2','--order','LSABWV',target];
}
export function parseRouteTrace(tool:TraceTool,family:TraceFamily,raw:string,address:string=TRACE_TARGETS[family]):RouteTrace{
 traceArgs(tool,family,address);
 if(Buffer.byteLength(raw)>MAX_BYTES)throw fail('OUTPUT_LIMIT');
 const target=address,root=object(JSON.parse(raw));
 let rows:unknown,destination:RouteTrace['destination']='unconfirmed';
 if(tool==='nexttrace'){
  if(root.schema_version!==1||root.protocol!=='icmp'||!sameIp(ip(root.resolved_ip),target))throw fail('INVALID_TRACE_SCHEMA');
  if(root.end_reason!=='completed')throw fail('TRACE_NOT_COMPLETED');
  const p=object(root.effective_parameters);
  if(p.max_per_hop!==COUNT||p.max_hops!==MAX_HOPS||p.data_provider!=='disable-geoip'||p.rdns!==false)throw fail('UNEXPECTED_TRACE_PARAMETERS');
  rows=root.stats;
  if(root.path_end!==null&&root.path_end!==undefined){
   const end=object(root.path_end);
   destination=end.reason==='destination_reached'?'replied':end.reason==='unreachable'?'unreachable':end.reason==='max_hops'?'max_hops':'unconfirmed';
  }
 }else{
  const report=object(root.report),meta=object(report.mtr);
  if(!sameIp(ip(meta.dst),target)||meta.tests!==COUNT)throw fail('INVALID_TRACE_SCHEMA');
  rows=report.hubs;
 }
 if(!Array.isArray(rows)||rows.length>MAX_HOPS*8)throw fail('INVALID_TRACE_ROWS');
 const hops=rows.map(x=>hop(object(x),tool==='nexttrace'));
 if(tool==='mtr'&&hops.some(h=>sameIp(h.ip,target)&&h.sent>0&&h.loss!==null&&h.loss<100))destination='replied';
 return {destination,hops};
}
export async function runTrace(tool:TraceTool,family:TraceFamily,address:string=TRACE_TARGETS[family]):Promise<Result<RouteTrace>>{
 const args=traceArgs(tool,family,address),start=performance.now();
 if(!['linux','darwin'].includes(platform()))return {status:'unavailable',reason:'PLATFORM_UNSUPPORTED',elapsedMs:0};
 let dir:string|undefined;
 try{
  dir=await mkdtemp(join(tmpdir(),'lifeos-network-trace-'));
  const {stdout}=await run(tool,args,{encoding:'utf8',cwd:dir,timeout:35000,killSignal:'SIGKILL',maxBuffer:MAX_BYTES,
   env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin',HOME:dir,XDG_CONFIG_HOME:dir,LC_ALL:'C',NODE_ENV:'production'}});
  return {status:'ok',value:parseRouteTrace(tool,family,stdout,address),elapsedMs:Math.round(performance.now()-start)};
 }catch(error){
  const e=error as {code?:unknown;killed?:boolean;signal?:unknown}|null;
  const reason=e?.killed?'TRACE_TERMINATED':typeof e?.code==='number'?'TRACE_EXIT_'+e.code:typeof e?.code==='string'&&/^[A-Z][A-Z0-9_]{0,49}$/.test(e.code)?e.code:'TRACE_FAILED';
  return {status:e?.code==='ENOENT'?'unavailable':'failed',reason,elapsedMs:Math.round(performance.now()-start)};
 }finally{if(dir)await rm(dir,{recursive:true,force:true});}
}
export async function collectTraces(mode:TraceMode,family:TraceFamily,measure=runTrace,address:string=TRACE_TARGETS[family]):Promise<TraceEvidence[]>{
 if(mode!=='both'&&!TRACE_TOOLS.includes(mode))throw fail('INVALID_TRACE_OPTIONS');
 if(family!==4&&family!==6)throw fail('INVALID_TRACE_OPTIONS');
 validateTraceTarget(address,family);
 const tools=mode==='both'?TRACE_TOOLS:[mode];
 const rows:TraceEvidence[]=[];
 for(const tool of tools){const result=await measure(tool,family,address);rows.push({tool,family,target:address,checkedAt:new Date().toISOString(),result});}
 return rows;
}
