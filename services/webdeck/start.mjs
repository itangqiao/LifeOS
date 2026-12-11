import {createServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {authInstance,createPool,checkRuntime,repositoryDatabase,configuredOrigin} from './auth.mjs';
import {createWebDeckHandler} from './http.mjs';
import {loadWebDeckAssets} from './assets.mjs';
const env=process.env,baseURL=configuredOrigin(env.WEBDECK_ORIGIN);
const authPool=createPool(env.WEBDECK_AUTH_DATABASE_URL,true),businessPool=createPool(env.WEBDECK_DATABASE_URL);
try{
 await checkRuntime(authPool,'webdeck_auth_runtime');await checkRuntime(businessPool,'webdeck_runtime');
 const auth=authInstance({baseURL,secret:env.WEBDECK_AUTH_SECRET,database:authPool});
 const assets=await loadWebDeckAssets();
 const server=createServer({key:await readFile(env.WEBDECK_TLS_KEY),cert:await readFile(env.WEBDECK_TLS_CERT),minVersion:'TLSv1.2'},createWebDeckHandler({baseURL,auth,db:repositoryDatabase(businessPool),assets,embedParentOrigin:env.WEBDECK_EMBED_PARENT_ORIGIN}));
 server.requestTimeout=15000;server.headersTimeout=10000;server.maxHeadersCount=50;
 const port=Number(env.WEBDECK_PORT||new URL(baseURL).port||443);if(!Number.isInteger(port)||port<1||port>65535)throw Error('invalid port');
 // LAN binding must be explicitly configured by operator; never modify LifeOS Shell.
 server.listen(port,env.WEBDECK_BIND||'127.0.0.1',()=>console.log('WebDeck HTTPS API listening'));
 const stop=()=>{server.close(async()=>{await Promise.allSettled([authPool.end(),businessPool.end()]);process.exit(0);});};
 process.once('SIGTERM',stop);process.once('SIGINT',stop);
}catch{await Promise.allSettled([authPool.end(),businessPool.end()]);console.error('WebDeck startup failed; verify operator configuration');process.exitCode=1;}
