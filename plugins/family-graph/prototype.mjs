// Test-only loopback server. Fixed fictional fixture; no file import, real
// archive, host cookie or plugin capability. All edits disappear on exit.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {parseFamily} from './src/model.ts';
import {createWorkbench} from './src/workbench.ts';
import {createLayoutCache} from './src/layout-cache.ts';
import {searchDialect} from './src/dialect.ts';
import {randomBytes} from 'node:crypto';
const fixture=parseFamily(JSON.parse(await readFile(new URL('./example.json',import.meta.url),'utf8')));
const workbench=createWorkbench(fixture,createRequire(import.meta.url)('relationship.js'));
const layoutCache=createLayoutCache(dot=>execFileSync('dot',['-Tplain'],{input:dot,encoding:'utf8',timeout:3000,maxBuffer:256*1024,stdio:['pipe','pipe','ignore']}));
const token=randomBytes(24).toString('hex');
const html=await readFile(new URL('./prototype/index.html',import.meta.url));
const js=await readFile(new URL('./prototype/client.js',import.meta.url));
const css=await readFile(new URL('./prototype/style.css',import.meta.url));
const send=(res,status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(data);};
const json=(res,status,data)=>send(res,status,JSON.stringify(data));
const server=createServer(async(req,res)=>{
 try{
  const address=server.address(),origin='http://127.0.0.1:'+address.port;
  if(req.headers.host!=='127.0.0.1:'+address.port){json(res,403,{error:'invalid host'});return;}
  const url=new URL(req.url,origin);
  if(req.method==='GET'&&url.pathname==='/'){send(res,200,Buffer.from(html.toString().replace('__TOKEN__',token)),'text/html; charset=utf-8');return;}
  if(req.method==='GET'&&url.pathname==='/client.js'){send(res,200,js,'text/javascript; charset=utf-8');return;}
  if(req.method==='GET'&&url.pathname==='/style.css'){send(res,200,css,'text/css; charset=utf-8');return;}
  if(req.method!=='POST'||url.pathname!=='/api'||req.headers.origin!==origin||req.headers['x-family-token']!==token||req.headers['content-type']!=='application/json'){json(res,403,{error:'invalid request'});return;}
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>32*1024){json(res,413,{error:'too large'});return;}chunks.push(chunk);}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(data.op==='view'){
   const result=workbench.view(data.options);
   json(res,200,{revision:result.revision,members:workbench.members(),records:workbench.records(),history:result.history,graph:layoutCache.layout(result.graph),quality:workbench.quality(),route:result.graph.route,matched:result.graph.matched,total:result.graph.total});
  }else if(data.op==='dictionary'){json(res,200,searchDialect(data.query,data.scope,data.region));}
  else if(data.op==='pair'){json(res,200,workbench.pair(data.from,data.to));}
  else if(data.op==='preview'){const p=workbench.preview(data.revision,data.patch);json(res,200,{beforeRevision:p.beforeRevision,afterRevision:p.afterRevision,changed:p.changed,counts:p.counts,quality:p.quality});}
  else if(data.op==='apply'){json(res,200,workbench.applyInMemory(data.revision,data.patch));}
  else if(data.op==='undo'){json(res,200,workbench.undo(data.revision));}
  else if(data.op==='redo'){json(res,200,workbench.redo(data.revision));}
  else json(res,400,{error:'unknown action'});
 }catch(error){if(!res.headersSent){const conflict=error instanceof Error&&error.message==='stale family revision';json(res,conflict?409:400,{error:conflict?'数据版本已变化，请刷新后重新预检':'操作校验失败：请核对成员、关系和必填字段'});}else res.end();}
});
server.requestTimeout=10000;
server.headersTimeout=10000;
server.listen(0,'127.0.0.1',()=>console.log('FAMILY_PROTOTYPE_URL=http://127.0.0.1:'+server.address().port));
