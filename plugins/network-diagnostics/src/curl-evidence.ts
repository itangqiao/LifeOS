import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isIP } from 'node:net';
import { platform } from 'node:os';
import type { NetworkReport,Result } from './diagnostics.ts';

export const TRACE_HOST='www.cloudflare.com';
export const QUALITY_TARGETS=['www.cloudflare.com','www.google.com','github.com'] as const;
export type QualityTarget=typeof QUALITY_TARGETS[number];
export type Path = {kind:'family';family:4|6}|{kind:'direct';address:string}|{kind:'http'|'socks5h';port:number};
export type CurlEvidence = {httpStatus:number; connectMs:number; tlsMs:number; totalMs:number; observed?:{ip:string;family:4|6;colo:string|null}};
export type QualityRow = {label:string;mode:'head'|'egress';result:Result<CurlEvidence>};
export type QualityOptions = {egress:boolean;httpPort?:number;socksPort?:number};
const marker='\nLIFEOS_CURL_V1 ';
const fail=(code:string)=>Object.assign(Error(code),{code});
const run=promisify(execFile);
function port(p:number){if(!Number.isInteger(p)||p<1||p>65535)throw fail('INVALID_PORT');return p;}
export function curlArgs(path:Path,egress:boolean,target:QualityTarget=TRACE_HOST):string[]{
 if(!QUALITY_TARGETS.includes(target)||(egress&&target!==TRACE_HOST))throw fail('INVALID_TARGET');
 const args=['-q','--silent','--show-error','--fail','--proto','=https','--connect-timeout','4','--max-time','8','--max-redirs','0','--write-out',marker+'%{http_code} %{time_connect} %{time_appconnect} %{time_total}\n'];
 if(path.kind==='direct'){
  const family=isIP(path.address);
  if(!family||path.address.includes('%'))throw fail('INVALID_ADDRESS');
  args.push('--proxy','','--noproxy','*',family===4?'--ipv4':'--ipv6','--resolve',target+':443:'+(family===6?'['+path.address+']':path.address));
 }else if(path.kind==='family'){
  if(path.family!==4&&path.family!==6)throw fail('INVALID_FAMILY');
  args.push('--proxy','','--noproxy','*',path.family===4?'--ipv4':'--ipv6');
 }else{
  args.push('--proxy',path.kind+'://127.0.0.1:'+port(path.port),'--noproxy','');
 }
 if(egress)args.push('--max-filesize','4096');
 else args.push('--head','--output','/dev/null');
 args.push('https://'+target+(egress?'/cdn-cgi/trace':'/'));
 return args;
}
export function parseCurlOutput(raw:string,egress:boolean):CurlEvidence{
 if(Buffer.byteLength(raw)>8192)throw fail('OUTPUT_LIMIT');
 const offset=raw.lastIndexOf(marker);
 if(offset<0)throw fail('INVALID_CURL_OUTPUT');
 const meta=raw.slice(offset+marker.length).trim().split(/\s+/);
 if(meta.length!==4||!/^\d{3}$/.test(meta[0])||meta.slice(1).some(x=>!/^\d+(?:\.\d+)?$/.test(x)))throw fail('INVALID_CURL_OUTPUT');
 const httpStatus=Number(meta[0]), [connectMs,tlsMs,totalMs]=meta.slice(1).map(x=>Math.round(Number(x)*1000));
 if(httpStatus<200||httpStatus>=400||!Number.isFinite(totalMs)||tlsMs<connectMs||totalMs<tlsMs||totalMs>10000)throw fail('INVALID_HTTP_EVIDENCE');
 const result:CurlEvidence={httpStatus,connectMs,tlsMs,totalMs};
 if(egress){
  if(httpStatus!==200)throw fail('TRACE_HTTP_STATUS');
  const body=raw.slice(0,offset);
  const ips=body.split(/\r?\n/).filter(x=>x.startsWith('ip=')).map(x=>x.slice(3));
  const colos=body.split(/\r?\n/).filter(x=>x.startsWith('colo=')).map(x=>x.slice(5));
  if(ips.length!==1||ips[0].includes('%'))throw fail('INVALID_TRACE_IP');
  const family=isIP(ips[0]);if(family!==4&&family!==6)throw fail('INVALID_TRACE_IP');
  result.observed={ip:ips[0],family,colo:colos.length===1&&/^[A-Z0-9]{3,8}$/.test(colos[0])?colos[0]:null};
 }
 return result;
}
export async function measureCurl(path:Path,egress:boolean,target:QualityTarget=TRACE_HOST):Promise<Result<CurlEvidence>>{
 const start=performance.now();
 if(!['linux','darwin'].includes(platform()))return {status:'unavailable',reason:'PLATFORM_UNSUPPORTED',elapsedMs:0};
 try{
  const {stdout}=await run('curl',curlArgs(path,egress,target),{encoding:'utf8',timeout:10000,maxBuffer:8192,
   env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',LC_ALL:'C',NODE_ENV:'production'}});
  return {status:'ok',value:parseCurlOutput(stdout,egress),elapsedMs:Math.round(performance.now()-start)};
 }catch(error){
  const code=(error as {code?:unknown}|null)?.code;
  const reason=typeof code==='number'&&Number.isInteger(code)?'CURL_EXIT_'+code:
   typeof code==='string'&&/^[A-Z][A-Z0-9_]{0,49}$/.test(code)?code:'PROBE_FAILED';
  return {status:code==='ENOENT'?'unavailable':'failed',reason,elapsedMs:Math.round(performance.now()-start)};
 }
}
/** Optional independent requests. No raw response, credentials or proxy environment retained. */
export async function collectQuality(report:NetworkReport,options:QualityOptions,measure=measureCurl):Promise<QualityRow[]>{
 const rows:Promise<QualityRow>[]=[];
 const add=(label:string,path:Path,egress:boolean)=>rows.push(measure(path,egress).then(result=>({label,mode:egress?'egress':'head',result})));
 if(options.egress){
  for(const f of report.families){
   if(f.dns.status==='ok')add('IPv'+f.family+' 直连',{kind:'direct',address:f.dns.value[0]},true);
   else rows.push(Promise.resolve({label:'IPv'+f.family+' 直连',mode:'egress',result:{status:'unavailable',reason:'DNS_PREREQUISITE_FAILED',elapsedMs:0}}));
  }
  if(options.httpPort!==undefined)add('HTTP 代理',{kind:'http',port:options.httpPort},true);
 }
 if(options.socksPort!==undefined)add('SOCKS5（代理解析）',{kind:'socks5h',port:options.socksPort},options.egress);
 return Promise.all(rows);
}
