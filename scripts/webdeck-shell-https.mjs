// Loopback TLS frontend. The optional fixed native plugin handler terminates its own authenticated requests; ordinary shell proxy still strips cookies.
import {createServer} from 'node:https';
import {request} from 'node:http';
import {readFile} from 'node:fs/promises';
import {webdeckOrigin,webdeckEmbedParent} from '../src/modules/webdeck-entry.ts';
import {parseShellPort} from '../src/supervisor/shell-port.mjs';
const hop=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','proxy-connection']);
function clean(headers){
 const named=new Set(String(headers.connection||'').toLowerCase().split(',').map(s=>s.trim()));
 return Object.fromEntries(Object.entries(headers).filter(([k])=>!hop.has(k)&&!named.has(k)&&!k.startsWith('x-forwarded-')&&!['forwarded','x-real-ip','cookie','set-cookie','referer'].includes(k)));
}
const nativePaths=new Set(['/api/webdeck/native-status','/api/webdeck/auth/sign-in/email','/api/webdeck/auth/sign-out','/api/webdeck/auth/get-session','/api/webdeck/workspace','/api/webdeck/mutations','/api/webdeck/license']);
export function createShellHttps({origin,deckOrigin,port,key,cert,nativeHandler=undefined,nativeOnly=false}){
 const parent=nativeOnly?webdeckOrigin(origin):webdeckEmbedParent(webdeckOrigin(deckOrigin),origin);
 if(!parent||nativeOnly&&!nativeHandler)throw Error('fixed HTTPS host configuration required');
 const host=new URL(parent).host,upstream='127.0.0.1:'+parseShellPort(String(port));
 const server=createServer({key,cert,minVersion:'TLSv1.2'},(req,res)=>{
  const method=req.method||'GET',target=req.url||'/',safe=method==='GET'||method==='HEAD',site=req.headers['sec-fetch-site'];
  const deny=(code)=>{res.writeHead(code,{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'});res.end('LifeOS local HTTPS request denied');};
  if(req.headers.host!==host||!target.startsWith('/')||target.startsWith('//')||target.includes('\\')||!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(method))return deny(403);
  if((site&&site!=='same-origin'&&!(safe&&site==='none'))||(req.headers.origin!==undefined&&req.headers.origin!==parent)||(!safe&&req.headers.origin!==parent))return deny(403);
  if(nativeHandler&&nativePaths.has(target)){
   // Dispatch only these exact paths after real TLS host/origin and Fetch Metadata checks.
   // Never forward authenticated plugin cookies or credentials to the Next shell.
   Promise.resolve(nativeHandler(req,res)).catch(()=>{if(!res.headersSent)deny(503);else res.destroy();});return;
  }
  const headers=clean(req.headers);headers.host=upstream;
  if(req.headers.origin===parent)headers.origin='http://'+upstream;
  const proxy=request({hostname:'127.0.0.1',port:Number(upstream.split(':')[1]),method,path:target,headers,timeout:15000},incoming=>{
   const out=clean(incoming.headers);
   if(typeof out.location==='string'&&out.location.startsWith('http://'+upstream+'/'))out.location=parent+out.location.slice(('http://'+upstream).length);
   res.writeHead(incoming.statusCode||502,out);incoming.pipe(res);
  });
  proxy.on('timeout',()=>proxy.destroy());proxy.on('error',()=>{if(!res.headersSent)deny(502);else res.destroy();});
  req.on('aborted',()=>proxy.destroy());res.on('close',()=>{if(!res.writableEnded)proxy.destroy();});req.pipe(proxy);
 });
 server.requestTimeout=20000;server.headersTimeout=10000;
 return server;
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).href===import.meta.url){
 const e=process.env,origin=webdeckOrigin(e.LIFEOS_WEBDECK_PARENT_ORIGIN);
 if(!origin)throw Error('LIFEOS_WEBDECK_PARENT_ORIGIN required');
 const port=Number(new URL(origin).port||443);
 const server=createShellHttps({origin,deckOrigin:e.LIFEOS_WEBDECK_ORIGIN,port:parseShellPort(e.LIFEOS_SHELL_PORT),key:await readFile(e.LIFEOS_HTTPS_KEY),cert:await readFile(e.LIFEOS_HTTPS_CERT)});
 server.listen(port,'127.0.0.1',()=>console.log('LifeOS local HTTPS ready: '+origin));
 for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>server.close());
}
