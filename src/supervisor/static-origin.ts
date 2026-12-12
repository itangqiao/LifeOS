import { createServer, type ServerResponse } from 'node:http';
import type { FilesystemSupervisor } from './filesystem.ts';
import { STATIC_PORT, STATIC_ORIGIN, HEALTH_MARKER } from './service-health.ts';
import { webdeckOrigin } from '../modules/webdeck-entry.ts';
import { parseShellPort } from './shell-port.mjs';
export { STATIC_PORT, STATIC_ORIGIN };
const STATIC_CSP="sandbox; default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
/** Separate loopback origin; no management API, script execution, cookie handling, or general file serving. */
export function createStaticOrigin(manager:Pick<FilesystemSupervisor,'preview'>,storeId='',shellPortValue?:string,httpsParent?:string){
 const shellPort=parseShellPort(shellPortValue);
 const parent=webdeckOrigin(httpsParent);
 if(httpsParent&&!parent)throw Error('Invalid HTTPS shell ancestor');
 const csp=`${STATIC_CSP}; frame-ancestors http://127.0.0.1:${shellPort} http://localhost:${shellPort}${parent?' '+parent:''}`;
 function send(res:ServerResponse,status:number,body:string,type='text/plain; charset=utf-8'){
  res.writeHead(status,{'Content-Type':type,'Content-Security-Policy':csp,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()'});
  res.end(body);
 }
 const server=createServer(async(req,res)=>{
  if(req.headers.host!=='127.0.0.1:'+req.socket.localPort){send(res,403,'Invalid host');return;}
  if(req.method!=='GET'){send(res,405,'Method not allowed');return;}
  if(req.url==='/health'){res.setHeader('X-LifeOS-Service',HEALTH_MARKER);if(storeId)res.setHeader('X-LifeOS-Store',storeId);send(res,200,'LifeOS static origin ready');return;}
  const match=/^\/view\/([a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*)$/.exec(req.url??'');
  if(!match||match[1].length>96){send(res,404,'Not found');return;}
  try{
   const result=await manager.preview(match[1]);
   send(res,200,result.html,'text/html; charset=utf-8');
  }catch{
   // Do not disclose host paths or store state to the preview origin.
   send(res,404,'Plugin page unavailable');
  }
 });
 server.requestTimeout=10000;
 server.headersTimeout=5000;
 return server;
}
