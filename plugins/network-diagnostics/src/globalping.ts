import { isIP } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

const API='https://api.globalping.io/v1/measurements';
const MAX_BODY=512*1024,MAX_PROBES=3,MAX_HOPS=64;
export const GLOBALPING_TYPES=['ping','traceroute','mtr'] as const;
export type GlobalpingType=typeof GLOBALPING_TYPES[number];
export type GlobalpingLocation={country?:string;asn?:number;network?:string;limit:1};
export type GlobalpingOptions={type:GlobalpingType;locations:GlobalpingLocation[]};
type Obj=Record<string,unknown>;
export type RemoteStats={sent:number;received:number;loss:number;min:number|null;avg:number|null;max:number|null};
export type RemoteHop={index:number;ip:string|null;asn:number[];rtts:number[];stats:RemoteStats|null};
export type RemoteProbe={country:string;city:string;network:string;asn:number|null;status:'finished'|'failed'|'offline'|'in-progress'|'invalid';failureSource:string|null;address:string|null;stats:RemoteStats|null;hops:RemoteHop[]};
export type GlobalpingReport={type:GlobalpingType;target:string;locations:GlobalpingLocation[];id:string|null;expected:number|null;state:'finished'|'partial'|'failed';reason:string|null;probes:RemoteProbe[]};
const fail=(code:string)=>Object.assign(Error(code),{code});
const target='1.1.1.1';
function obj(x:unknown):Obj{if(!x||typeof x!=='object'||Array.isArray(x))throw fail('INVALID_RESPONSE');return x as Obj;}
function number(x:unknown,min:number,max:number,int=false):number{
 if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max||(int&&!Number.isInteger(x)))throw fail('INVALID_METRIC');return x;
}
function text(x:unknown,max=100):string{
 return typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max):'';
}
function ip(x:unknown):string|null{return typeof x==='string'&&!x.includes('%')&&isIP(x)?x:null;}
function id(x:unknown):string{if(typeof x!=='string'||! /^[A-Za-z0-9_-]{6,100}$/.test(x))throw fail('INVALID_MEASUREMENT_ID');return x;}
/** Explicit selectors: country code, optional ASN or network, at most three probes. */
export function parseLocations(input:string):GlobalpingLocation[]{
 const parts=input.split(',');
 if(parts.length<1||parts.length>MAX_PROBES)throw fail('INVALID_LOCATIONS');
 const result=parts.map(part=>{
  const match=/^([A-Z]{2})(?:\+AS([1-9][0-9]{0,9})|\+([A-Za-z][A-Za-z0-9 ._-]{0,59}))?$/.exec(part);
  if(!match)throw fail('INVALID_LOCATION');
  const asn=match[2]?number(Number(match[2]),1,4294967295,true):undefined;
  return {country:match[1],...(asn!==undefined?{asn}:match[3]?{network:match[3]}:{}),limit:1 as const};
 });
 if(new Set(parts.map(x=>x.toLowerCase())).size!==parts.length)throw fail('DUPLICATE_LOCATION');
 return result;
}
export function buildMeasurement(options:GlobalpingOptions){
 if(!GLOBALPING_TYPES.includes(options.type)||options.locations.length<1||options.locations.length>MAX_PROBES)throw fail('INVALID_OPTIONS');
 const locations=parseLocations(options.locations.map(l=>l.country+(l.asn!==undefined?'+AS'+l.asn:l.network?'+'+l.network:'')).join(','));
 return {type:options.type,target,locations,limit:locations.length,inProgressUpdates:false,measurementOptions:{protocol:'ICMP',ipVersion:4,...(options.type==='traceroute'?{}:{packets:3})}};
}
function stats(x:unknown):RemoteStats{
 const s=obj(x),sent=number(s.total,0,100,true),received=number(s.rcv,0,sent,true),loss=number(s.loss,0,100);
 if(sent===0)throw fail('INVALID_METRIC');
 const metric=(v:unknown)=>received?number(v,0,120000):null;
 const min=metric(s.min),avg=metric(s.avg),max=metric(s.max);
 if(min!==null&&avg!==null&&max!==null&&(min>avg||avg>max))throw fail('INVALID_METRIC');
 return {sent,received,loss,min,avg,max};
}
function parseHops(x:unknown,type:GlobalpingType):RemoteHop[]{
 if(!Array.isArray(x)||x.length>MAX_HOPS)throw fail('INVALID_HOPS');
 return x.map((v,i)=>{
  const h=obj(v),timings=h.timings??[];
  if(!Array.isArray(timings)||timings.length>100)throw fail('INVALID_TIMINGS');
  return {index:i+1,ip:ip(h.resolvedAddress),asn:Array.isArray(h.asn)?h.asn.slice(0,8).map(a=>number(a,1,4294967295,true)):[],rtts:timings.map(t=>number(obj(t).rtt,0,120000)),stats:type==='mtr'?stats(h.stats):null};
 });
}
function parseProbe(x:unknown,type:GlobalpingType):RemoteProbe{
 const fallback:RemoteProbe={country:'',city:'',network:'',asn:null,status:'invalid',failureSource:null,address:null,stats:null,hops:[]};
 try{
  const row=obj(x),p=obj(row.probe),r=obj(row.result);
  const result:RemoteProbe={...fallback,country:text(p.country,3),city:text(p.city),network:text(p.network),asn:typeof p.asn==='number'&&Number.isInteger(p.asn)&&p.asn>0&&p.asn<=4294967295?p.asn:null,address:ip(r.resolvedAddress)};
  if(r.status!=='finished'&&r.status!=='failed'&&r.status!=='offline'&&r.status!=='in-progress')return result;
  result.status=r.status;
  if(['target','resolver','internal'].includes(String(r.failureSource)))result.failureSource=String(r.failureSource);
  if(result.status==='finished'){
   try{if(type==='ping')result.stats=stats(r.stats);else result.hops=parseHops(r.hops,type);}
   catch{result.status='invalid';}
  }
  return result;
 }catch{return fallback;}
}
export function parseMeasurement(raw:unknown,expectedId:string,options:GlobalpingOptions,expectedCount:number){
 const root=obj(raw);
 if(root.id!==expectedId||root.type!==options.type||root.target!==target||(root.status!=='finished'&&root.status!=='in-progress')||!Array.isArray(root.results)||root.results.length>expectedCount)throw fail('INVALID_MEASUREMENT');
 return {state:root.status,probes:root.results.map(p=>parseProbe(p,options.type))};
}
async function readJson(response:Response):Promise<unknown>{
 if(!response.ok){await response.body?.cancel();throw fail('HTTP_'+response.status);}
 const declared=Number(response.headers.get('content-length')??0);
 if(declared>MAX_BODY){await response.body?.cancel();throw fail('OUTPUT_LIMIT');}
 if(!response.body)throw fail('INVALID_RESPONSE');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BODY)throw fail('OUTPUT_LIMIT');chunks.push(value);}
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function errorCode(e:unknown):string{
 const code=(e as {code?:unknown}|null)?.code;
 return typeof code==='string'&&/^[A-Z][A-Z0-9_]{0,49}$/.test(code)?code:(e as {name?:string}|null)?.name==='TimeoutError'?'REQUEST_TIMEOUT':'REQUEST_FAILED';
}
/** One POST, no automatic retries or credentials, at most 15 GETs, 2 s between polls. */
export async function collectGlobalping(options:GlobalpingOptions,fetcher:typeof fetch=fetch,pause:(ms:number)=>Promise<unknown>=sleep):Promise<GlobalpingReport>{
 const payload=buildMeasurement(options);
 const report:GlobalpingReport={type:payload.type,target:payload.target,locations:payload.locations,id:null,expected:null,state:'failed',reason:null,probes:[]};
 const deadline=Date.now()+60000;
 const request=async(url:string,init:RequestInit={})=>{
  const remaining=deadline-Date.now();if(remaining<=0)throw fail('POLL_TIMEOUT');
  return readJson(await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(Math.min(8000,remaining)),headers:{'Accept':'application/json',...(init.method==='POST'?{'Content-Type':'application/json'}:{})}}));
 };
 try{
  const created=obj(await request(API,{method:'POST',body:JSON.stringify(payload)}));
  report.id=id(created.id);report.expected=number(created.probesCount,0,payload.limit,true);
  if(report.expected===0)throw fail('NO_PROBES');
  for(let i=0;i<15;i++){
   await pause(2000);
   const current=parseMeasurement(await request(API+'/'+report.id),report.id,options,report.expected);
   report.probes=current.probes;
   if(current.state==='finished'){
    report.state='finished';
    if(report.probes.length!==report.expected||report.probes.some(p=>p.status!=='finished')){report.state='partial';report.reason='INCOMPLETE_PROBES';}
    return report;
   }
  }
  throw fail('POLL_TIMEOUT');
 }catch(e){
  report.state=report.id?'partial':'failed';report.reason=errorCode(e);return report;
 }
}
