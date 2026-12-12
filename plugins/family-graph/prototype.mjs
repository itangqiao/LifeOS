// Default fictional demo; explicit local editor mode is a trusted desktop CLI.
// No LifeOS host capability, public listener, cookie or database connection.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {parseFamily} from './src/model.ts';
import {createWorkbench} from './src/workbench.ts';
import {createLayoutCache} from './src/layout-cache.ts';
import {searchDialect,compareDialect} from './src/dialect.ts';
import {randomBytes,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {decodeFamily} from './src/archive.ts';
import {readPrivate,writePrivateNew} from './src/private-files.ts';
const args=process.argv.slice(2);
const creating=args.length===3&&args[0]==='--local-new'&&args[1]==='--save-dir'&&!!args[2];
const opening=args.length===4&&args[0]==='--local-archive'&&!!args[1]&&args[2]==='--save-dir'&&!!args[3];
if(args.length&&!creating&&!opening){console.error('Usage: prototype.mjs [--local-new --save-dir DIR | --local-archive FILE --save-dir DIR]');process.exit(2);}
const local=creating||opening,saveDir=local?resolve(args.at(-1)):null;
const fixture=creating?parseFamily({focus:'ego',people:[{id:'ego',name:'我',sex:'unknown'}],links:[]}):opening?decodeFamily(await readPrivate(args[1])):parseFamily(JSON.parse(await readFile(new URL('./example.json',import.meta.url),'utf8')));
const workbench=createWorkbench(fixture,createRequire(import.meta.url)('relationship.js'));
let savedRevision=opening?workbench.view().revision:null,savedFile=null,saving=false;
const storage=revision=>({local,dirty:local&&revision!==savedRevision,savedFile});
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
  if(req.method==='GET'&&url.pathname==='/'){send(res,200,Buffer.from(html.toString().replace('__TOKEN__',token).replace('__EDITOR_MODE__',local?'本机私有档案编辑 · 修改后请保存新版本':'开发原型 · 固定虚构资料 · 编辑仅在内存中生效').replace('__SAVE_HIDDEN__',local?'':'hidden')),'text/html; charset=utf-8');return;}
  if(req.method==='GET'&&url.pathname==='/client.js'){send(res,200,js,'text/javascript; charset=utf-8');return;}
  if(req.method==='GET'&&url.pathname==='/style.css'){send(res,200,css,'text/css; charset=utf-8');return;}
  if(req.method!=='POST'||url.pathname!=='/api'||req.headers.origin!==origin||req.headers['x-family-token']!==token||req.headers['content-type']!=='application/json'){json(res,403,{error:'invalid request'});return;}
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>32*1024){json(res,413,{error:'too large'});return;}chunks.push(chunk);}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(data.op==='view'){
   const result=workbench.view(data.options);
   json(res,200,{revision:result.revision,members:workbench.members(),records:workbench.records(),history:result.history,graph:layoutCache.layout(result.graph),quality:workbench.quality(),route:result.graph.route,matched:result.graph.matched,total:result.graph.total,storage:storage(result.revision)});
  }else if(data.op==='pedigree'){json(res,200,workbench.pedigree(data.focus,data.left,data.right,data.scope));}
  else if(data.op==='dictionary'){json(res,200,searchDialect(data.query,data.scope,data.region));}
  else if(data.op==='dictionary-compare'){json(res,200,compareDialect(data.query,data.left,data.right,data.scope));}
  else if(data.op==='pair'){json(res,200,workbench.pair(data.from,data.to,data.regions));}
  else if(data.op==='preview'){const p=workbench.preview(data.revision,data.patch);json(res,200,{beforeRevision:p.beforeRevision,afterRevision:p.afterRevision,changed:p.changed,counts:p.counts,quality:p.quality});}
  else if(data.op==='apply'){json(res,200,workbench.applyInMemory(data.revision,data.patch));}
  else if(data.op==='save'){
   if(!local){json(res,403,{error:'示例模式不可保存'});return;}
   if(saving){json(res,409,{error:'正在保存，请刷新后重试'});return;}
   const bytes=workbench.exportArchive(data.revision),filename='family-'+randomUUID()+'.json';
   saving=true;
   try{await writePrivateNew(join(saveDir,filename),bytes);savedRevision=data.revision;savedFile=filename;json(res,200,storage(workbench.view().revision));}
   catch{json(res,500,{error:'保存失败，请检查私有目录权限及磁盘空间；原档案未覆盖'});}
   finally{saving=false;}
  }
  else if(data.op==='undo'){json(res,200,workbench.undo(data.revision));}
  else if(data.op==='redo'){json(res,200,workbench.redo(data.revision));}
  else json(res,400,{error:'unknown action'});
 }catch(error){if(!res.headersSent){const conflict=error instanceof Error&&error.message==='stale family revision';json(res,conflict?409:400,{error:conflict?'数据版本已变化，请刷新后重新预检':'操作校验失败：请核对成员、关系和必填字段'});}else res.end();}
});
server.requestTimeout=10000;
server.headersTimeout=10000;
server.listen(0,'127.0.0.1',()=>console.log('FAMILY_PROTOTYPE_URL=http://127.0.0.1:'+server.address().port));
