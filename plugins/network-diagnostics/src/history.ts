import { mkdir,lstat,readdir,open,link,unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { constants } from 'node:fs';
import { randomUUID,createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { QUALITY_TARGETS } from './curl-evidence.ts';
import { publicIp } from './public-ip.ts';
import type { NetworkReport } from './diagnostics.ts';
import { parseMonitor,type MonitorState } from './monitor.ts';

const MAX_FILES=90,MAX_BYTES=32*1024;
const PATHS=['IPv4 直连','IPv6 直连','HTTP 代理','SOCKS5h 代理'];
const EGRESS_PATHS=['IPv4 直连','IPv6 直连','HTTP 代理','SOCKS5（代理解析）'];
type Point={target:string;path:string;port:number|null;attempted:number;successful:number;failed:number;unavailable:number;medianMs:number|null};
type Egress={path:string;port:number|null;ip:string};
type Route={tool:'mtr'|'nexttrace';family:4|6;target:string;fingerprint:string;hops:number;responded:boolean};
export type HistorySnapshot={schema:1;profile:string;checkedAt:string;points:Point[];egress:Egress[];routes:Route[];monitor?:MonitorState};
export type HistoryEvent={kind:'latency-increase'|'success-rate-drop'|'egress-change'|'route-change';key:string;before:string;after:string};
export type HistoryTrend={profile:string;count:number;skipped:number;monitor?:MonitorState;series:{key:string;points:{at:string;medianMs:number|null;successRate:number|null;attempted:number}[]}[];events:HistoryEvent[]};
export type HistoryConfig={profile:string;httpPort?:number;socksPort?:number};
const bad=()=>Error('Invalid network history');
export function validateProfile(value:string):string{if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}$/.test(value))throw bad();return value;}
function obj(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))throw bad();return x as Record<string,unknown>;}
function num(x:unknown,min:number,max:number,int=false):number{if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max||(int&&!Number.isInteger(x)))throw bad();return x;}
function arr(x:unknown,max:number):unknown[]{if(!Array.isArray(x)||x.length>max)throw bad();return x;}
function str(x:unknown):string{if(typeof x!=='string')throw bad();return x;}
function oneOf(x:unknown,values:readonly string[]):string{const s=str(x);if(!values.includes(s))throw bad();return s;}
function timestamp(x:unknown):string{const s=str(x);if(!Number.isFinite(Date.parse(s))||new Date(s).toISOString()!==s)throw bad();return s;}
function portFor(path:string,config:HistoryConfig):number|null{return path.startsWith('HTTP')?config.httpPort??null:path.startsWith('SOCKS')?config.socksPort??null:null;}
function parsePort(x:unknown,path:string):number|null{
 const proxy=path.startsWith('HTTP')||path.startsWith('SOCKS');
 if(!proxy){if(x!==null)throw bad();return null;}
 return num(x,1,65535,true);
}
const pointKey=(p:Point)=>JSON.stringify([p.target,p.path,p.port,p.attempted]);
const egressKey=(p:Egress)=>JSON.stringify([p.path,p.port]);
const routeKey=(r:Route)=>JSON.stringify([r.tool,r.family,r.target]);
function unique<T>(rows:T[],key:(row:T)=>string):T[]{if(new Set(rows.map(key)).size!==rows.length)throw bad();return rows;}
export function parseHistory(raw:unknown):HistorySnapshot{
 const x=obj(raw);if(x.schema!==1)throw bad();
 const points=unique(arr(x.points,12).map(v=>{
  const p=obj(v),target=oneOf(p.target,QUALITY_TARGETS),path=oneOf(p.path,PATHS),port=parsePort(p.port,path);
  const attempted=num(p.attempted,2,5,true),successful=num(p.successful,0,attempted,true),failed=num(p.failed,0,attempted,true),unavailable=num(p.unavailable,0,attempted,true);
  if(successful+failed+unavailable!==attempted)throw bad();
  const medianMs=successful?num(p.medianMs,0,10000):null;
  if(!successful&&p.medianMs!==null)throw bad();
  return {target,path,port,attempted,successful,failed,unavailable,medianMs};
 }),pointKey);
 const egress=unique(arr(x.egress,4).map(v=>{const e=obj(v),path=oneOf(e.path,EGRESS_PATHS),ip=str(e.ip);if(!isIP(ip)||ip.includes('%'))throw bad();return {path,port:parsePort(e.port,path),ip};}),egressKey);
 const routes=unique(arr(x.routes,2).map((v):Route=>{
  const r=obj(v),tool=oneOf(r.tool,['mtr','nexttrace']) as Route['tool'],family=r.family,target=str(r.target),fingerprint=str(r.fingerprint);
  if((family!==4&&family!==6)||isIP(target)!==family||!publicIp(target)||! /^[a-f0-9]{64}$/.test(fingerprint)||typeof r.responded!=='boolean')throw bad();
  return {tool,family,target,fingerprint,hops:num(r.hops,1,160,true),responded:r.responded};
 }),routeKey);
 return {schema:1,profile:validateProfile(str(x.profile)),checkedAt:timestamp(x.checkedAt),points,egress,routes,...(x.monitor===undefined?{}:{monitor:parseMonitor(x.monitor)})};
}
export function makeHistory(report:NetworkReport,config:HistoryConfig,checkedAt=new Date().toISOString()):HistorySnapshot{
 return parseHistory({schema:1,profile:config.profile,checkedAt,
  points:(report.series??[]).map(p=>({target:p.target,path:p.path,port:portFor(p.path,config),attempted:p.summary.attempted,successful:p.summary.successful,failed:p.summary.failed,unavailable:p.summary.unavailable,medianMs:p.summary.medianMs})),
  egress:(report.quality??[]).flatMap(q=>q.mode==='egress'&&q.result.status==='ok'&&q.result.value.observed?[{path:q.label,port:portFor(q.label,config),ip:q.result.value.observed.ip}]:[]),
  routes:(report.traces??[]).flatMap(t=>{
   if(t.result.status!=='ok'||!t.result.value.hops.length)return [];
   const hops=t.result.value.hops.map(h=>[h.ttl,h.ip] as const).sort((a,b)=>a[0]-b[0]||String(a[1]).localeCompare(String(b[1])));
   return [{tool:t.tool,family:t.family,target:t.target,fingerprint:createHash('sha256').update(JSON.stringify(hops)).digest('hex'),hops:hops.length,responded:t.result.value.destination==='replied'}];
  }),
 });
}
async function privateDir(dir:string){
 await mkdir(dir,{recursive:true,mode:0o700});
 const stat=await lstat(dir);
 if(!stat.isDirectory()||stat.isSymbolicLink()||(stat.mode&0o077)!==0||(process.getuid&&stat.uid!==process.getuid()))throw Error('History directory must be a private owner-only directory');
}
const filePattern=/^\d{13}-[a-f0-9-]{36}\.json$/;
async function readSnapshot(path:string):Promise<HistorySnapshot>{
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||(stat.mode&0o077)!==0||(process.getuid&&stat.uid!==process.getuid())||stat.size>MAX_BYTES)throw bad();
  const buf=Buffer.alloc(MAX_BYTES+1);let offset=0;
  while(offset<buf.length){const {bytesRead}=await handle.read(buf,offset,buf.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
  if(offset>MAX_BYTES)throw bad();return parseHistory(JSON.parse(buf.subarray(0,offset).toString('utf8')));
 }finally{await handle.close();}
}
export async function readHistory(root:string,profile:string):Promise<{snapshots:HistorySnapshot[];skipped:number}>{
 validateProfile(profile);
 await privateDir(root);
 const dir=join(root,profile);await privateDir(dir);
 const entries=await readdir(dir,{withFileTypes:true}),names=entries.filter(e=>filePattern.test(e.name)).map(e=>e.name).sort().reverse().slice(0,MAX_FILES);
 const snapshots:HistorySnapshot[]=[];let skipped=0;
 for(const name of names){
  try{const s=await readSnapshot(join(dir,name));if(s.profile!==profile||Date.parse(s.checkedAt)>Date.now()+60000||!name.startsWith(String(Date.parse(s.checkedAt)).padStart(13,'0')+'-'))throw bad();snapshots.push(s);}
  catch{skipped++;}
 }
 snapshots.sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt));
 return {snapshots,skipped};
}
/** Append immutable private snapshots using a same-directory temporary file and exclusive hard link.
 * Never delete user history automatically. Read only the newest 90 matching files. */
export async function appendHistory(root:string,snapshot:HistorySnapshot):Promise<void>{
 const s=parseHistory(snapshot);
 await privateDir(root);const dir=join(root,s.profile);await privateDir(dir);
 const name=String(Date.parse(s.checkedAt)).padStart(13,'0')+'-'+randomUUID()+'.json',temp=join(dir,'.tmp-'+randomUUID()),dest=join(dir,name);
 const data=JSON.stringify(s);if(Buffer.byteLength(data)>MAX_BYTES)throw bad();
 const handle=await open(temp,'wx',0o600);
 try{await handle.writeFile(data);await handle.sync();}finally{await handle.close();}
 try{await link(temp,dest);}finally{await unlink(temp);}
}
function rate(p:Point):number|null{const measured=p.successful+p.failed;return measured?Math.round(p.successful/measured*1000)/10:null;}
function keyText(key:string):string{return (JSON.parse(key) as unknown[]).filter(v=>v!==null).join(' / ');}
function median(values:number[]):number{const s=[...values].sort((a,b)=>a-b),mid=Math.floor(s.length/2);return s.length%2?s[mid]:(s[mid-1]+s[mid])/2;}
export function analyzeHistory(previous:HistorySnapshot[],current:HistorySnapshot,skipped=0):HistoryTrend{
 const prior=previous.filter(s=>s.profile===current.profile&&s.checkedAt<current.checkedAt).sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt)).slice(-MAX_FILES+1);
 const all=[...prior,current],series:HistoryTrend['series']=[],events:HistoryEvent[]=[];
 for(const p of current.points){
  const key=pointKey(p),matches=prior.flatMap(s=>s.points.filter(q=>pointKey(q)===key).map(q=>({at:s.checkedAt,q})));
  series.push({key:keyText(key),points:[...matches,{at:current.checkedAt,q:p}].map(({at,q})=>({at,medianMs:q.medianMs,successRate:rate(q),attempted:q.attempted}))});
  const baseline=matches.slice(-5).map(m=>m.q);
  const latency=baseline.flatMap(q=>q.medianMs!==null&&q.successful>=2?[q.medianMs]:[]);
  if(latency.length>=3&&p.medianMs!==null&&p.successful>=2){const b=median(latency);if(p.medianMs>=b*2&&p.medianMs-b>=50)events.push({kind:'latency-increase',key:keyText(key),before:String(b)+' ms',after:String(p.medianMs)+' ms'});}
  const rates=baseline.flatMap(q=>q.unavailable===0&&rate(q)!==null?[rate(q)!]:[]);
  const currentRate=rate(p);
  if(rates.length>=3&&currentRate!==null&&p.unavailable===0){const b=median(rates);if(b-currentRate>=25)events.push({kind:'success-rate-drop',key:keyText(key),before:b+'%',after:currentRate+'%'});}
 }
 for(const e of current.egress){const key=egressKey(e),last=[...prior].reverse().flatMap(s=>s.egress).find(x=>egressKey(x)===key);if(last&&last.ip!==e.ip)events.push({kind:'egress-change',key:keyText(key),before:last.ip,after:e.ip});}
 for(const r of current.routes){const key=routeKey(r),last=[...prior].reverse().flatMap(s=>s.routes).find(x=>routeKey(x)===key);if(last&&last.responded&&r.responded&&last.fingerprint!==r.fingerprint)events.push({kind:'route-change',key:keyText(key),before:last.hops+' 行 / '+last.fingerprint.slice(0,12),after:r.hops+' 行 / '+r.fingerprint.slice(0,12)});}
 return {profile:current.profile,count:all.length,skipped,series,events};
}

/** Serialize all history-enabled runs for a profile. Crash locks require explicit manual removal after verifying the owner exited. */
export async function withHistoryLock<T>(root:string,profile:string,fn:()=>Promise<T>):Promise<T>{
 validateProfile(profile);await privateDir(root);const dir=join(root,profile);await privateDir(dir);
 const path=join(dir,'.run-lock');
 const handle=await open(path,'wx',0o600);
 try{await handle.writeFile(JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));await handle.sync();return await fn();}
 finally{await handle.close();await unlink(path);}
}
