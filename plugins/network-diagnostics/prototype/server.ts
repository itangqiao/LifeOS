import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { decodeDraft,renderPrototype } from './page.ts';
import { renderHistory,renderHistoryDetail } from './history.ts';
import { decodeJsonField,importConfig,importEvidence,renderTransfer } from './transfer.ts';
/** Explicit loopback-only, stateless development preview. No diagnostic execution or external requests. */
export async function startPrototype(){
 let origin='';
 const server=createServer({requestTimeout:5000,headersTimeout:5000,maxHeaderSize:8192},async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');
  const respond=(status:number,body:string)=>{res.statusCode=status;res.end(body);};
  if(req.headers.host!==new URL(origin).host||!req.url||!req.url.startsWith('/')||req.url.startsWith('//'))return respond(404,'Not found');
  const url=new URL(req.url,origin);
  if(url.origin!==origin)return respond(404,'Not found');
  if(req.method==='GET'){
   if(url.pathname==='/'&&!url.search)return respond(200,renderPrototype());
   if(url.pathname==='/config/import'&&!url.search)return respond(200,renderTransfer('config'));
   if(url.pathname==='/evidence'&&!url.search)return respond(200,renderTransfer('evidence'));
   if(url.pathname==='/history'){
    const state=url.searchParams.get('state')??'all';
    if([...url.searchParams.keys()].some(k=>k!=='state')||url.searchParams.getAll('state').length>1||!['all','running','completed','failed','cancelled'].includes(state))return respond(400,'Invalid filter');
    return respond(200,renderHistory(state));
   }
   if(url.pathname==='/history/detail'){
    if([...url.searchParams.keys()].some(k=>k!=='id')||url.searchParams.getAll('id').length!==1)return respond(400,'Invalid detail');
    const detail=renderHistoryDetail(url.searchParams.get('id')!);return detail===null?respond(404,'Not found'):respond(200,detail);
   }
   return respond(404,'Not found');
  }
  if(!['/','/config/import','/evidence'].includes(url.pathname)||url.search)return respond(405,'Method not allowed');
  if(req.method!=='POST')return respond(405,'Method not allowed');
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/x-www-form-urlencoded')return respond(403,'Rejected request');
  const limit=url.pathname==='/evidence'?300*1024:url.pathname==='/config/import'?40*1024:4096;
  if(Number(req.headers['content-length']??0)>limit)return respond(413,'Request too large');
  try{
   const chunks:Buffer[]=[];let size=0;
   for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>limit)throw Error('Request too large');chunks.push(b);}
   const body=Buffer.concat(chunks).toString('utf8');
   if(url.pathname==='/config/import')return respond(200,renderPrototype(importConfig(decodeJsonField(body))));
   if(url.pathname==='/evidence')return respond(200,renderTransfer('evidence',false,importEvidence(decodeJsonField(body))));
   respond(200,renderPrototype(decodeDraft(body)));
  }catch{if(url.pathname!=='/')return respond(400,renderTransfer(url.pathname==='/evidence'?'evidence':'config',true));respond(400,'Invalid preview configuration');}
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});
 origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 return {origin,close:()=>new Promise<void>((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();})};
}
