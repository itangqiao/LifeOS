import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { decodeDraft,renderPrototype } from './page.ts';
/** Explicit loopback-only, stateless development preview. No diagnostic execution or external requests. */
export async function startPrototype(){
 let origin='';
 const server=createServer({requestTimeout:5000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  const respond=(status:number,body:string)=>{res.statusCode=status;res.end(body);};
  if(req.headers.host!==new URL(origin).host||req.url!=='/')return respond(404,'Not found');
  if(req.method==='GET')return respond(200,renderPrototype());
  if(req.method!=='POST')return respond(405,'Method not allowed');
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/x-www-form-urlencoded')return respond(403,'Rejected request');
  if(Number(req.headers['content-length']??0)>4096)return respond(413,'Request too large');
  try{
   const chunks:Buffer[]=[];let size=0;
   for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>4096)throw Error('Request too large');chunks.push(b);}
   respond(200,renderPrototype(decodeDraft(Buffer.concat(chunks).toString('utf8'))));
  }catch{respond(400,'Invalid preview configuration');}
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});
 origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 return {origin,close:()=>new Promise<void>((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();})};
}
