// Only the LifeOS launcher owns this child and its IPC channel. No PID files,
 // arbitrary commands, URLs, signals, or browser-supplied credentials.
import {fork} from 'node:child_process';
import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {resolve} from 'node:path';
import {access,readFile} from 'node:fs/promises';
import {constants} from 'node:fs';
const required=['WEBDECK_ORIGIN','WEBDECK_DATABASE_URL','WEBDECK_AUTH_DATABASE_URL','WEBDECK_AUTH_SECRET','WEBDECK_TLS_KEY','WEBDECK_TLS_CERT'];
/** @returns {{enabled:boolean,missing:string[],childEnv?:Record<string,string>}} */
export function managedWebdeckConfig(env,shellPort){
 if(env.LIFEOS_WEBDECK_MANAGED!=='1')return {enabled:false,missing:[]};
 const missing=required.filter(k=>!env[k]);
 let origin,port;
 try{
  origin=new URL(env.WEBDECK_ORIGIN);
  port=Number(origin.port||443);
  if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash||origin.origin!==env.WEBDECK_ORIGIN||origin.origin!==env.LIFEOS_WEBDECK_ORIGIN||port<1024||port===shellPort||port===3001||
    (env.WEBDECK_PORT!==undefined&&env.WEBDECK_PORT!==String(port))||(env.WEBDECK_BIND!==undefined&&env.WEBDECK_BIND!=='127.0.0.1'))throw Error();
 }catch{missing.push('HTTPS_ORIGIN_OR_PORT');}
 try{
  const parent=new URL(env.LIFEOS_WEBDECK_PARENT_ORIGIN);
  if(parent.protocol!=='https:'||parent.username||parent.password||parent.origin!==env.LIFEOS_WEBDECK_PARENT_ORIGIN||parent.origin!==env.WEBDECK_EMBED_PARENT_ORIGIN||parent.hostname===origin?.hostname)throw Error();
 }catch{missing.push('HTTPS_HOST_PARENT');}
 if(env.WEBDECK_AUTH_SECRET&&env.WEBDECK_AUTH_SECRET.length<32)missing.push('AUTH_SECRET_LENGTH');
 const childEnv={};
 for(const key of [...required,'WEBDECK_EMBED_PARENT_ORIGIN','PATH','HOME','TMPDIR','TEMP','TMP','SystemRoot','LANG','NODE_EXTRA_CA_CERTS'])if(env[key]!==undefined)childEnv[key]=env[key];
 childEnv.LIFEOS_PLUGIN_HOME=resolve(env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
 childEnv.WEBDECK_BIND='127.0.0.1';childEnv.WEBDECK_PORT=String(port);
 return {enabled:true,missing,childEnv};
}
export async function checkWebdeckFiles(env,root=resolve('.')){
 const issues=[];
 const [major,minor]=process.versions.node.split('.').map(Number);
 if(major<22||major===22&&minor<16)issues.push('NODE_VERSION');
 const deps=[['better-auth','1.7.30'],['pg','8.16.3']];
 for(const [name,version] of deps){
  try{const p=JSON.parse(await readFile(resolve(root,'services/webdeck/node_modules',name,'package.json'),'utf8'));if(p.version!==version)throw Error();}catch{issues.push('DEPENDENCY_'+name);}
 }
 try{await Promise.all(['index.html','app.js','app.css','homarr-grid.txt'].map(name=>access(resolve(root,'services/webdeck-ui/dist',name),constants.R_OK)));}catch{issues.push('WEBDECK_UI_BUILD');}
 for(const key of ['WEBDECK_TLS_KEY','WEBDECK_TLS_CERT']){try{await access(env[key],constants.R_OK);}catch{issues.push(key+'_UNREADABLE');}}
 for(const [key,role] of [['WEBDECK_DATABASE_URL','webdeck_runtime'],['WEBDECK_AUTH_DATABASE_URL','webdeck_auth_runtime']]){
  try{const u=new URL(env[key]);if(!['postgres:','postgresql:'].includes(u.protocol)||u.pathname!=='/webdeck'||decodeURIComponent(u.username)!==role||u.search||u.hash)throw Error();}catch{issues.push(key+'_INVALID');}
 }
 return issues;
}
export async function createWebdeckController(env,shellPort){
 const config=managedWebdeckConfig(env,shellPort);
 if(config.enabled&&!config.missing.length)config.missing.push(...await checkWebdeckFiles(config.childEnv));
 const token=randomBytes(32).toString('hex');
 let child=null,state=config.enabled?(config.missing.length?'configuration-required':'stopped'):'unmanaged';
 let stage=null,deadline=0,lastHealth=0,healthPending=false,killTimer=null,closing=false;
 function snapshot(){return {state,stage,missing:config.missing,checkedAt:new Date().toISOString()};}
 function stop(next='stopped'){
  if(!child||state==='stopping')return;
  const target=child;state='stopping';if(next==='stopped')stage=null;
  target.kill('SIGTERM');clearTimeout(killTimer);
  killTimer=setTimeout(()=>{if(child===target)target.kill('SIGKILL');},5000);killTimer.unref();
  target.once('close',()=>{if(state==='stopping')state=next;});
 }
 function start(){
  if(closing||!config.enabled||config.missing.length||child||!['stopped','failed'].includes(state))return;
  state='starting';stage=null;deadline=Date.now()+20000;lastHealth=0;healthPending=false;
  let target;try{target=fork(resolve('services/webdeck/start.mjs'),[],{env:config.childEnv,execArgv:['--experimental-strip-types'],stdio:['ignore','inherit','inherit','ipc']});}catch{state='failed';stage='process';return;}child=target;
  target.on('message',m=>{
   if(child!==target||state==='stopping'||!m||m.type!=='webdeck-health')return;
   healthPending=false;lastHealth=Date.now();
   if(m.ready===true){state='running';stage=null;}else{state='degraded';stage='database-or-service';}
  });
  target.on('error',()=>{if(child===target){state='failed';stage='process';}});
  target.on('close',()=>{if(child===target){child=null;healthPending=false;clearTimeout(killTimer);if(state!=='stopping'){state='failed';stage=stage||'process-exit';}}});
 }
 const timer=setInterval(()=>{
  if(!child||state==='stopping')return;
  if(state==='starting'&&Date.now()>deadline){stage='startup-timeout';stop('failed');return;}
  if(!['running','degraded'].includes(state))return;
  if(Date.now()-lastHealth>12000){state='degraded';stage='health-timeout';healthPending=false;}
  if(!healthPending&&child.connected){healthPending=true;child.send({type:'webdeck-check'},e=>{if(e)healthPending=false;});}
 },4000);timer.unref();
 const control=await createWebdeckControlServer({snapshot,start,stop,token});
 return {env:control.env,close(){closing=true;clearInterval(timer);control.close();stop();}};
}

export async function createWebdeckControlServer({snapshot,start,stop,token=randomBytes(32).toString('hex')}){
 const server=createServer((req,res)=>{
  const supplied=req.headers.authorization||'';
  const expected='Bearer '+token;
  if(req.socket.remoteAddress!=='127.0.0.1'||typeof supplied!=='string'||Buffer.byteLength(supplied)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))){res.writeHead(403).end();return;}
  if(req.headers['content-length']&&req.headers['content-length']!=='0'||req.headers['transfer-encoding']){res.writeHead(400).end();return;}
  if(req.method==='POST'&&req.url==='/start')start();
  else if(req.method==='POST'&&req.url==='/stop')stop();
  else if(req.method!=='GET'||req.url!=='/status'){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(snapshot()));
 });
 server.requestTimeout=3000;server.headersTimeout=3000;
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
 return {env:{LIFEOS_WEBDECK_CONTROL_PORT:String(server.address().port),LIFEOS_WEBDECK_CONTROL_TOKEN:token},close(){server.close();}};
}
