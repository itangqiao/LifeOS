import {createServer} from 'node:https';
import {readFile,realpath} from 'node:fs/promises';
import {FilesystemSupervisor} from '../../src/supervisor/filesystem.ts';
import {webdeckEnabled,webdeckEmbedParent} from '../../src/modules/webdeck-entry.ts';
import {authInstance,createPool,checkRuntime,repositoryDatabase,configuredOrigin} from './auth.mjs';
import {createWebDeckHandler} from './http.mjs';
import {loadWebDeckAssets} from './assets.mjs';
const env=process.env;
let authPool,businessPool,server,stopping=false,checking=false;
const stop=()=>{
 if(stopping)return;stopping=true;
 const done=async()=>{await Promise.allSettled([authPool?.end(),businessPool?.end()]);process.exit(0);};
 if(server?.listening)server.close(done);else void done();
};
process.once('SIGTERM',stop);process.once('SIGINT',stop);
if(process.send)process.once('disconnect',stop);
async function verify(){
 await checkRuntime(authPool,'webdeck_auth_runtime');await checkRuntime(businessPool,'webdeck_runtime');
 await authPool.query({text:'SELECT 1 FROM webdeck_auth."user" LIMIT 0',query_timeout:2500});
 await businessPool.query({text:'SELECT 1 FROM webdeck.workspace LIMIT 0',query_timeout:2500});
}
function report(ready){if(process.connected&&process.send)process.send({type:'webdeck-health',ready},()=>{});}
try{
 if(!process.send||!process.connected||!env.LIFEOS_PLUGIN_HOME||!env.WEBDECK_EMBED_PARENT_ORIGIN||env.WEBDECK_BIND!=='127.0.0.1')throw Error('LifeOS launcher required');
 const baseURL=configuredOrigin(env.WEBDECK_ORIGIN);
 if(!webdeckEmbedParent(baseURL,env.WEBDECK_EMBED_PARENT_ORIGIN))throw Error('LifeOS HTTPS parent required');
 const store=await realpath(env.LIFEOS_PLUGIN_HOME);
 const supervisor=new FilesystemSupervisor(store,undefined,undefined,500);
 const hostActivation=async()=>webdeckEnabled(await supervisor.status());
 if(!await hostActivation())throw Error('WebDeck plugin inactive');
 authPool=createPool(env.WEBDECK_AUTH_DATABASE_URL,true);businessPool=createPool(env.WEBDECK_DATABASE_URL);
 await verify();
 const auth=authInstance({baseURL,secret:env.WEBDECK_AUTH_SECRET,database:authPool});
 const assets=await loadWebDeckAssets();
 server=createServer({key:await readFile(env.WEBDECK_TLS_KEY),cert:await readFile(env.WEBDECK_TLS_CERT),minVersion:'TLSv1.2'},createWebDeckHandler({baseURL,auth,db:repositoryDatabase(businessPool),assets,embedParentOrigin:env.WEBDECK_EMBED_PARENT_ORIGIN,hostActivation}));
 server.requestTimeout=15000;server.headersTimeout=10000;server.maxHeadersCount=50;
 const port=Number(env.WEBDECK_PORT||new URL(baseURL).port||443);if(!Number.isInteger(port)||port<1||port>65535)throw Error('invalid port');
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,env.WEBDECK_BIND||'127.0.0.1',ok);});
 console.log('WebDeck HTTPS API listening');report(true);
 process.on('message',async m=>{if(m?.type!=='webdeck-check'||checking||stopping)return;checking=true;try{await verify();report(server.listening);}catch{report(false);}finally{checking=false;}});
}catch{
 await Promise.allSettled([authPool?.end(),businessPool?.end()]);console.error('WebDeck startup failed; verify operator configuration');process.exitCode=1;if(process.connected){process.removeListener('disconnect',stop);process.disconnect();}
}
