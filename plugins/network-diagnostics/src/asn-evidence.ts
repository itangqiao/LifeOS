import { BlockList,isIP } from 'node:net';
import { publicIp } from './public-ip.ts';
import type { NetworkReport,Result } from './diagnostics.ts';
const API='https://stat.ripe.net/data/network-info/data.json';
const MAX_LOOKUPS=20,MAX_BODY=128*1024;
export const NETWORKS:Readonly<Record<number,string>>={
 4134:'中国电信 ChinaNet (163)',4809:'中国电信 CN2',23764:'中国电信 CTGNet',
 4837:'中国联通 China169',9929:'中国联通 CUII (9929)',10099:'中国联通国际',
 9808:'中国移动 CMNET',58453:'中国移动国际 CMI',58807:'中国移动国际 NII (CMIN2)',
};
export type Origin={prefix:string;asns:number[]};
export type OriginRow={ip:string;result:Result<Origin>};
export type AsnHop={hop:number;ip:string|null;asns:number[];source:'RIPEstat'|'Globalping'|'unconfirmed';networks:string[]};
export type AsnPath={label:string;target:string;hops:AsnHop[];recognized:number[];commercialGrade:'unconfirmed';returnPath:'unconfirmed'};
export type AsnReport={checkedAt:string;lookupEnabled:boolean;eligible:number;queried:number;lookups:OriginRow[];paths:AsnPath[]};
const fail=(code:string)=>Object.assign(Error(code),{code});
function obj(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw fail('INVALID_ORIGIN_RESPONSE');
 return value as Record<string,unknown>;
}
function asn(value:unknown):number{
 const n=typeof value==='string'&&/^\d{1,10}$/.test(value)?Number(value):value;
 if(typeof n!=='number'||!Number.isInteger(n)||n<1||n>4294967295)throw fail('INVALID_ASN');
 return n;
}
export function parseOrigin(raw:unknown,address:string):Origin{
 if(!publicIp(address))throw fail('NON_PUBLIC_ADDRESS');
 const root=obj(raw);
 if(root.status!=='ok')throw fail('ORIGIN_API_STATUS');
 const data=obj(root.data);
 if(typeof data.prefix!=='string'||!Array.isArray(data.asns)||data.asns.length>32)throw fail('INVALID_ORIGIN_RESPONSE');
 const parts=data.prefix.split('/'),family=isIP(address);
 if(parts.length!==2||isIP(parts[0])!==family||!/^\d{1,3}$/.test(parts[1]))throw fail('INVALID_PREFIX');
 const bits=Number(parts[1]);if(bits<1||bits>(family===4?32:128))throw fail('INVALID_PREFIX');
 const list=new BlockList(),kind=family===4?'ipv4':'ipv6';
 list.addSubnet(parts[0],bits,kind);if(!list.check(address,kind))throw fail('PREFIX_MISMATCH');
 const asns=[...new Set(data.asns.map(asn))].sort((a,b)=>a-b);
 if(!asns.length)throw fail('NO_ORIGIN_ASN');
 return {prefix:data.prefix,asns};
}
export async function lookupOrigin(address:string,fetcher:typeof fetch=fetch):Promise<Result<Origin>>{
 if(!publicIp(address))return {status:'unavailable',reason:'NON_PUBLIC_ADDRESS',elapsedMs:0};
 const start=performance.now();
 try{
  const url=new URL(API);url.searchParams.set('resource',address);
  const response=await fetcher(url,{redirect:'error',signal:AbortSignal.timeout(5000),headers:{Accept:'application/json'}});
  if(!response.ok){await response.body?.cancel();throw fail('HTTP_'+response.status);}
  if(!response.body)throw fail('INVALID_ORIGIN_RESPONSE');
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY)throw fail('OUTPUT_LIMIT');chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const result=parseOrigin(JSON.parse(Buffer.concat(chunks).toString('utf8')),address);
  return {status:'ok',value:result,elapsedMs:Math.round(performance.now()-start)};
 }catch(e){
  const code=(e as {code?:unknown}|null)?.code;
  return {status:'failed',reason:typeof code==='string'&&/^[A-Z][A-Z0-9_]{0,49}$/.test(code)?code:'LOOKUP_FAILED',elapsedMs:Math.round(performance.now()-start)};
 }
}
function labels(asns:number[]):string[]{return asns.flatMap(n=>NETWORKS[n]?[NETWORKS[n]]:[]);}
function path(label:string,target:string,hops:AsnHop[]):AsnPath{
 return {label,target,hops,recognized:[...new Set(hops.flatMap(h=>h.asns.filter(n=>NETWORKS[n])))],commercialGrade:'unconfirmed',returnPath:'unconfirmed'};
}
/** Only local trace hop candidates are queried, never interfaces, DNS servers or egress IPs as separate inputs.
 * Globalping-provided ASN evidence is retained locally without additional lookups. */
export async function collectAsnEvidence(report:NetworkReport,enabled=false,lookup=lookupOrigin):Promise<AsnReport>{
 const local=(report.traces??[]).filter(t=>t.result.status==='ok');
 const eligible=[...new Set(local.flatMap(t=>t.result.status==='ok'?t.result.value.hops.flatMap(h=>h.ip&&publicIp(h.ip)?[h.ip]:[]):[]))];
 const lookups:OriginRow[]=[];
 if(enabled){
  for(let i=0;i<Math.min(eligible.length,MAX_LOOKUPS);i+=3){
   const batch=eligible.slice(i,Math.min(i+3,MAX_LOOKUPS));
   const rows=await Promise.all(batch.map(async ip=>({ip,result:await lookup(ip)})));
   lookups.push(...rows);
   if(rows.some(r=>r.result.status==='failed'&&r.result.reason==='HTTP_429'))break;
  }
 }
 const paths:AsnPath[]=local.flatMap(t=>t.result.status==='ok'?[path(t.tool+' IPv'+t.family,t.target,t.result.value.hops.map(h=>{
  const found=lookups.find(r=>r.ip===h.ip)?.result,asns=found?.status==='ok'?found.value.asns:[];
  return {hop:h.ttl,ip:h.ip,asns,source:asns.length?'RIPEstat':'unconfirmed',networks:labels(asns)};
 }))]:[]);
 for(const p of report.globalping?.probes??[]){
  if(!p.hops.length)continue;
  paths.push(path('Globalping '+[p.country,p.city,p.network].filter(Boolean).join(' '),report.globalping!.target,p.hops.map(h=>({hop:h.index,ip:h.ip,asns:h.asn,source:h.asn.length?'Globalping':'unconfirmed',networks:labels(h.asn)}))));
 }
 return {checkedAt:new Date().toISOString(),lookupEnabled:enabled,eligible:eligible.length,queried:lookups.length,lookups,paths};
}
