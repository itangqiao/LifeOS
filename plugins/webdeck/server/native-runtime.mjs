// Native plugin service owned by the LifeOS launcher. No independent application listener.
import {readFile} from 'node:fs/promises';
import {X509Certificate} from 'node:crypto';
import {createSecureContext} from 'node:tls';
import {isIP} from 'node:net';
import {resolve} from 'node:path';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {webdeckEnabled,webdeckOrigin} from '../../../src/modules/webdeck-entry.ts';
import {createWebdeckControlServer} from '../../../src/supervisor/webdeck-process.mjs';
import {createShellHttps} from '../../../scripts/webdeck-shell-https.mjs';
import {createWebDeckHandler} from './http.mjs';

export async function nativeHostTLS(env,shellPort){
 const origin=webdeckOrigin(env.LIFEOS_HTTPS_ORIGIN);
 if(!origin||origin!==env.LIFEOS_HTTPS_ORIGIN)throw Error('invalid LifeOS HTTPS origin');
 const u=new URL(origin),port=Number(u.port||443);
 if(port<1024||port===shellPort||port===3001)throw Error('invalid LifeOS HTTPS port');
 const key=await readFile(env.LIFEOS_HTTPS_KEY),cert=await readFile(env.LIFEOS_HTTPS_CERT);
 createSecureContext({key,cert,minVersion:'TLSv1.2'});
 const x=new X509Certificate(cert),host=u.hostname.replace(/^\[|\]$/g,''),now=Date.now();
 if(!Number.isFinite(Date.parse(x.validFrom))||!Number.isFinite(Date.parse(x.validTo))||now<Date.parse(x.validFrom)||now>Date.parse(x.validTo)||!(isIP(host)?x.checkIP(host):x.checkHost(host)))throw Error('invalid LifeOS certificate');
 return {origin,port,key,cert};
}
/** @returns {string[]} */
export function nativeConfigIssues(env){
 const missing=[];
 for(const [key,role] of [['WEBDECK_DATABASE_URL','webdeck_runtime'],['WEBDECK_AUTH_DATABASE_URL','webdeck_auth_runtime']]){
  try{const u=new URL(env[key]);if(!['postgres:','postgresql:'].includes(u.protocol)||u.pathname!=='/webdeck'||decodeURIComponent(u.username)!==role||u.search||u.hash)throw Error();}catch{missing.push(key+'_INVALID');}
 }
 if(typeof env.WEBDECK_AUTH_SECRET!=='string'||env.WEBDECK_AUTH_SECRET.length<32)missing.push('AUTH_SECRET_LENGTH');
 return missing;
}
async function verifyDatabase(auth,business,checkRuntime){
 for(const [pool,role,table] of [[auth,'webdeck_auth_runtime','webdeck_auth."user"'],[business,'webdeck_runtime','webdeck.workspace']]){
  await checkRuntime(pool,role);
  const v=await pool.query({text:"SELECT current_setting('server_version_num')::int AS version",query_timeout:2500});
  if(v.rows[0]?.version<170000||v.rows[0]?.version>=180000)throw Error('PG17 required');
  await pool.query({text:'SELECT 1 FROM '+table+' LIMIT 0',query_timeout:2500});
 }
}
async function createRuntime(env,origin,active){
 const adapter=await import('../../../services/webdeck/auth.mjs');
 let authPool,businessPool;
 try{
  authPool=adapter.createPool(env.WEBDECK_AUTH_DATABASE_URL,true);businessPool=adapter.createPool(env.WEBDECK_DATABASE_URL);
  const verify=()=>verifyDatabase(authPool,businessPool,adapter.checkRuntime);
  await verify();
  const license=await Promise.all(['SOURCE.md','LICENSE'].map(name=>readFile(new URL('../vendor/homarr-grid/'+name,import.meta.url),'utf8')));
  const assets=new Map([['/licenses/homarr-grid.txt',{body:Buffer.from(license.join('\n\n'))}]]);
  const handler=createWebDeckHandler({baseURL:origin,auth:adapter.authInstance({baseURL:origin,secret:env.WEBDECK_AUTH_SECRET,database:authPool,nativeHost:true}),db:adapter.repositoryDatabase(businessPool),assets,nativeHost:true,hostActivation:active});
  return {handler,verify,close:async()=>{await Promise.allSettled([authPool.end(),businessPool.end()]);}};
 }catch(e){await Promise.allSettled([authPool?.end(),businessPool?.end()]);throw e;}
}
export async function checkNativeDeployment(env,shellPort){
 const tls=await nativeHostTLS(env,shellPort);
 const issues=nativeConfigIssues(env);if(issues.length)throw Error('native database configuration required');
 const runtime=await createRuntime(env,tls.origin,async()=>false);
 await runtime.close();
}
export async function createNativeWebdeckController(env,shellPort){
 const tls=await nativeHostTLS(env,shellPort),missing=nativeConfigIssues(env);
 const supervisor=new FilesystemSupervisor(resolve(env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store'),undefined,undefined,500);
 const installed=async()=>webdeckEnabled(await supervisor.status());
 let runtime=null,state=missing.length?'configuration-required':'stopped',stage=null,closing=false,pending=Promise.resolve(),healthPending=false,generation=0;
 const snapshot=()=>({state,stage,missing,checkedAt:new Date().toISOString()});
 function start(){
  if(closing||missing.length||!['stopped','failed'].includes(state))return;
  const epoch=++generation;state='starting';stage=null;
  pending=pending.then(async()=>{
   if(epoch!==generation)return;
   let candidate;
   try{
    if(!await installed())throw Error('inactive');
    candidate=await createRuntime(env,tls.origin,async()=>epoch===generation&&state==='running'&&await installed());
    if(epoch!==generation||!await installed()){
     await candidate.close();candidate=null;
     if(epoch===generation)state='stopped';return;
    }
    runtime=candidate;state='running';
   }catch{await candidate?.close();if(epoch===generation){state='failed';stage='database-or-service';}}
  });
 }
 function stop(){
  if(!['starting','running','degraded','failed'].includes(state))return;
  ++generation;state='stopping';stage=null;
  pending=pending.then(async()=>{const old=runtime;runtime=null;await old?.close();state='stopped';});
 }
 const nativeHandler=async(req,res)=>{
  // Check authoritative activation before returning even a runtime status.
  const reject=code=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'});res.end(JSON.stringify({error:code===403?'plugin_inactive':'service_unavailable'}));};
  try{if(!await installed())return reject(403);if(state!=='running'||!runtime)return reject(503);await runtime.handler(req,res);}
  catch{if(!res.headersSent)reject(503);else res.destroy();}
 };
 const gateway=createShellHttps({...tls,port:shellPort,nativeHandler,nativeOnly:true});
 await new Promise((ok,fail)=>{gateway.once('error',fail);gateway.listen(tls.port,'127.0.0.1',ok);});
 let control;
 try{control=await createWebdeckControlServer({snapshot,start,stop});}catch(e){gateway.close();throw e;}
 const timer=setInterval(async()=>{
  if(!runtime||healthPending||!['running','degraded'].includes(state))return;
  healthPending=true;const current=runtime,epoch=generation;
  try{if(!await installed()){if(epoch===generation)stop();return;}await current.verify();if(epoch===generation){state='running';stage=null;}}
  catch{if(epoch===generation){state='degraded';stage='database-or-service';}}
  finally{healthPending=false;}
 },2000);timer.unref();
 return {origin:tls.origin,env:control.env,close(){closing=true;clearInterval(timer);control.close();gateway.close();stop();}};
}
