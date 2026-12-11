import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
// Private authenticated control transport owned by the LifeOS launcher.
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
