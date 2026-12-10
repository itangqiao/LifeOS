import { networkInterfaces, platform } from 'node:os';
import { Resolver, getServers } from 'node:dns/promises';
import { isIP } from 'node:net';
import { connect as tlsConnect } from 'node:tls';
import { request } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export const TARGET = 'www.cloudflare.com';
const TIMEOUT = 4000;
export type Result<T> = { status:'ok'; value:T; elapsedMs:number } | { status:'failed'|'unavailable'; reason:string; elapsedMs:number };
export type InterfaceAddress = { name:string; family:4|6; address:string; cidr:string|null; internal:boolean };
export type Gateway = { family:4|6; gateway:string|null; interface:string|null };
export type FamilyReport = { family:4|6; dns:Result<string[]>; tls:Result<{address:string}> };
export type NetworkReport = {
 checkedAt:string; platform:string; target:string; interfaces:InterfaceAddress[];
 dnsServers:string[]; gateways:Result<Gateway[]>; families:FamilyReport[];
 proxyVariables:string[]; proxy:Result<{port:number; statusCode:200}>;
};
const elapsed = (start:number)=>Math.round(performance.now()-start);
function reason(error:unknown):string {
 const code = (error as {code?:unknown}|null)?.code;
 return typeof code==='string' && /^[A-Z][A-Z0-9_]{0,49}$/.test(code) ? code : 'PROBE_FAILED';
}
export async function attempt<T>(fn:()=>Promise<T>):Promise<Result<T>> {
 const start=performance.now();
 try{return {status:'ok',value:await fn(),elapsedMs:elapsed(start)};}
 catch(e){return {status:'failed',reason:reason(e),elapsedMs:elapsed(start)};}
}
const unavailable = (why:string):Result<never>=>({status:'unavailable',reason:why,elapsedMs:0});
export function interfaceAddresses():InterfaceAddress[]{
 return Object.entries(networkInterfaces()).flatMap(([name,entries])=>(entries??[]).flatMap(e=>{
  const family=isIP(e.address);
  return family===4||family===6?[{name,family,address:e.address,cidr:e.cidr,internal:e.internal}]:[];
 }));
}
const run = promisify(execFile);
export function parseLinuxRoutes(raw:string,family:4|6):Gateway[]{
 const rows:unknown=JSON.parse(raw);
 if(!Array.isArray(rows))throw Error('invalid routes');
 return rows.map(row=>{
  if(!row||typeof row!=='object'||row.dst!=='default')throw Error('invalid default route');
  const gateway=typeof row.gateway==='string'&&isIP(row.gateway)===family?row.gateway:null;
  const device=typeof row.dev==='string'?row.dev:null;
  return {family,gateway,interface:device};
 });
}
export function parseMacRoute(raw:string,family:4|6):Gateway[]{
 const gateway=raw.match(/^\s*gateway:\s*(\S+)/m)?.[1];
 const device=raw.match(/^\s*interface:\s*(\S+)/m)?.[1];
 if(!gateway&&!device)throw Error('invalid default route');
 return [{family,gateway:gateway&&isIP(gateway)===family?gateway:null,interface:device??null}];
}
async function routes(family:4|6):Promise<Gateway[]>{
 const options={timeout:2000,maxBuffer:64*1024,encoding:'utf8' as const,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LC_ALL:'C',NODE_ENV:'production' as const}};
 if(platform()==='linux'){
  const {stdout}=await run('ip',['-j',family===4?'-4':'-6','route','show','default'],options);
  return parseLinuxRoutes(stdout,family);
 }
 const {stdout}=await run('/sbin/route',['-n','get',family===4?'-inet':'-inet6','default'],options);
 return parseMacRoute(stdout,family);
}
async function gatewayEvidence():Promise<Result<Gateway[]>>{
 if(!['linux','darwin'].includes(platform()))return unavailable('PLATFORM_UNSUPPORTED');
 const start=performance.now();
 const results=await Promise.allSettled([routes(4),routes(6)]);
 // A failed family makes the combined route result incomplete; do not claim no route.
 if(results.every(r=>r.status==='fulfilled'))return {status:'ok',value:results.flatMap(r=>r.status==='fulfilled'?r.value:[]),elapsedMs:elapsed(start)};
 return {status:'unavailable',reason:'DEFAULT_ROUTE_INCOMPLETE_OR_TOOL_MISSING',elapsedMs:elapsed(start)};
}
export function directTls(address:string):Promise<{address:string}>{
 if(!isIP(address))return Promise.reject(Error('invalid IP'));
 return new Promise((resolve,reject)=>{
  const socket=tlsConnect({host:address,port:443,servername:TARGET,rejectUnauthorized:true});
  const timer=setTimeout(()=>socket.destroy(Object.assign(Error('timeout'),{code:'ETIMEDOUT'})),TIMEOUT);
  socket.once('error',e=>{clearTimeout(timer);reject(e);});
  socket.once('secureConnect',()=>{clearTimeout(timer);socket.destroy();resolve({address});});
  socket.once('close',()=>{clearTimeout(timer);reject(Object.assign(Error('closed'),{code:'ECONNRESET'}));});
 });
}
export function validateProxyPort(port:number):number{
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('proxy port must be an integer between 1 and 65535');
 return port;
}
/** Explicit unauthenticated loopback HTTP proxy only. A 200 is CONNECT acceptance, not end-to-end TLS. */
export function proxyConnect(port:number):Promise<{port:number;statusCode:200}>{
 validateProxyPort(port);
 return new Promise((resolve,reject)=>{
  const req=request({hostname:'127.0.0.1',port,method:'CONNECT',path:TARGET+':443',headers:{Host:TARGET+':443'},agent:false});
  const timer=setTimeout(()=>req.destroy(Object.assign(Error('timeout'),{code:'ETIMEDOUT'})),TIMEOUT);
  req.once('error',e=>{clearTimeout(timer);reject(e);});
  req.once('connect',(response,socket)=>{
   clearTimeout(timer);socket.destroy();
   if(response.statusCode===200)resolve({port,statusCode:200});
   else reject(Object.assign(Error('CONNECT rejected'),{code:'PROXY_HTTP_'+(response.statusCode??0)}));
  });
  req.once('response',response=>{clearTimeout(timer);response.destroy();reject(Object.assign(Error('CONNECT rejected'),{code:'PROXY_HTTP_'+(response.statusCode??0)}));});
  req.once('close',()=>{clearTimeout(timer);reject(Object.assign(Error('closed'),{code:'ECONNRESET'}));});
  req.end();
 });
}
export function proxyVariableNames(env:Readonly<Record<string,string|undefined>>=process.env):string[]{
 return ['HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy'].filter(key=>Boolean(env[key]));
}
export type Probes = {
 resolve:(family:4|6)=>Promise<string[]>;
 tls:(address:string)=>Promise<{address:string}>;
 proxy:(port:number)=>Promise<{port:number;statusCode:200}>;
 gateways:()=>Promise<Result<Gateway[]>>;
};
export async function collectNetwork(port?:number, overrides:Partial<Probes>={}):Promise<NetworkReport>{
 if(port!==undefined)validateProxyPort(port);
 const resolver=new Resolver({timeout:TIMEOUT,tries:1});
 const probes:Probes={
  resolve:family=>family===4?resolver.resolve4(TARGET):resolver.resolve6(TARGET),
  tls:directTls,proxy:proxyConnect,gateways:gatewayEvidence,...overrides,
 };
 const checkedAt=new Date().toISOString();
 const interfaces=interfaceAddresses(),dnsServers=getServers(),proxyVariables=proxyVariableNames();
 const familyReport=async(family:4|6):Promise<FamilyReport>=>{
  const dns=await attempt(async()=>{
   const addresses=(await probes.resolve(family)).filter(a=>isIP(a)===family).slice(0,16);
   if(!addresses.length)throw Object.assign(Error('no address'),{code:'NO_ADDRESS'});
   return addresses;
  });
  const tls=dns.status==='ok'?await attempt(()=>probes.tls(dns.value[0])):unavailable('DNS_PREREQUISITE_FAILED');
  return {family,dns,tls};
 };
 const [gateways,v4,v6,proxy]=await Promise.all([
  probes.gateways(),familyReport(4),familyReport(6),
  port===undefined?Promise.resolve(unavailable('PROXY_PORT_NOT_PROVIDED')):attempt(()=>probes.proxy(port)),
 ]);
 return {checkedAt,platform:platform(),target:TARGET,interfaces,dnsServers,gateways,families:[v4,v6],proxyVariables,proxy};
}
