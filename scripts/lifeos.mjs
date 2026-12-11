import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { parseShellPort } from '../src/supervisor/shell-port.mjs';
const mode=process.argv[2];
if(!['dev','start'].includes(mode)||process.argv.length!==3){console.error('Usage: node scripts/lifeos.mjs dev|start');process.exit(2);}
const shellPort=parseShellPort(process.env.LIFEOS_SHELL_PORT);
const shellUrl=`http://127.0.0.1:${shellPort}`;
const require=createRequire(import.meta.url);
const next=require.resolve('next/dist/bin/next');
const home=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
await mkdir(home,{recursive:true,mode:0o700});
const canonical=await realpath(home);
const store=createHash('sha256').update(canonical).digest('hex');
const env={...process.env,LIFEOS_PLUGIN_HOME:canonical,LIFEOS_SHELL_PORT:String(shellPort),PORT:String(shellPort)};
// Database credentials stay in the operator launcher; never pass them to the Next shell.
for(const key of Object.keys(env))if(key.startsWith('WEBDECK_')||key.startsWith('LIFEOS_WEBDECK_CONTROL_'))delete env[key];
let webdeck;
const children=new Set();
let stopping=false,exitCode=0;
function stop(code=0){
 if(stopping)return;
 stopping=true;exitCode=code;webdeck?.close();
 for(const child of children)if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
 const timer=setTimeout(()=>{for(const child of children)if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');},5000);timer.unref();
 if(!children.size)process.exitCode=exitCode;
}
function launch(name,args,extraEnv={}){
 const child=spawn(process.execPath,args,{env:{...env,...extraEnv},stdio:'inherit',shell:false});
 children.add(child);
 child.on('error',e=>{console.error(name+': '+e.message);stop(1);});
 child.on('close',(code,signal)=>{
  children.delete(child);
  if(!stopping){console.error(name+' exited unexpectedly: '+(code??signal));stop(code||1);}
  if(!children.size)process.exitCode=exitCode;
 });
 return child;
}
process.on('SIGINT',()=>stop(0));process.on('SIGTERM',()=>stop(0));
async function ready(url,validate,child){
 const deadline=Date.now()+30000;
 while(!stopping&&Date.now()<deadline){
  try{
   const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(800)});
   const ok=r.ok&&validate(r);await r.body?.cancel();
   if(ok&&child.exitCode===null&&child.signalCode===null&&!stopping)return;
  }catch{}
  await delay(250);
 }
 if(!stopping)throw Error('Startup health check timed out: '+url);
}
async function assertFree(port){
 const {createServer}=await import('node:net');
 await new Promise((resolve,reject)=>{
   const server=createServer();server.once('error',()=>reject(Error('Loopback port '+port+' unavailable; stop the existing service first')));
   server.listen(port,'127.0.0.1',()=>server.close(err=>err?reject(err):resolve()));
 });
}
try{
 await assertFree(shellPort);await assertFree(3001);
 if(!stopping){
 const staticChild=launch('Static origin',['--experimental-strip-types',resolve('scripts/plugin-serve.ts')]);
 await ready('http://127.0.0.1:3001/health',r=>r.headers.get('x-lifeos-service')==='lifeos-static-v1'&&r.headers.get('x-lifeos-store')===store,staticChild);
 if(!stopping){
 if(process.env.LIFEOS_WEBDECK_MANAGED==='1'&&!process.env.LIFEOS_HTTPS_ORIGIN)throw Error('WebDeck configuration migrated: set LIFEOS_HTTPS_ORIGIN, LIFEOS_HTTPS_KEY and LIFEOS_HTTPS_CERT');
 webdeck=process.env.LIFEOS_HTTPS_ORIGIN
  ?await (await import('../plugins/webdeck/server/native-runtime.mjs')).createNativeWebdeckController({...process.env,LIFEOS_PLUGIN_HOME:canonical},shellPort)
  :{env:{},close(){}};
 if(stopping){webdeck.close();}else{
 const app=launch('LifeOS',[next,mode,'--hostname','127.0.0.1','--port',String(shellPort)],webdeck.env);
 await ready(`${shellUrl}/api/modules`,()=>true,app);
 if(!stopping)console.log(`LifeOS ready: ${webdeck.origin??shellUrl} (static origin 3001)`);
 }
 }
 }
}catch(e){console.error(e instanceof Error?e.message:String(e));stop(1);}
