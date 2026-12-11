import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { FilesystemSupervisor } from '@/src/supervisor/filesystem';
import { decodePackage, packDirectory, LIMITS } from '@/packages/plugin-sdk/src/package';
import { RequestError, checkLocalRequest, readBoundedBody, parseDecision, parseActivation } from '@/src/supervisor/web-policy';
import { checkStaticHealth, storeIdentity } from '@/src/supervisor/service-health';
import {webdeckControl} from '@/src/supervisor/webdeck-control';
import {webdeckEnabled} from '@/src/modules/webdeck-entry';
import {businessAppRecipes} from '@/src/modules/plugin-apps';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const manager=()=>new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'),undefined,undefined,500);
const response=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function builtinWebdeck(rollback=false){
 const pkg=await packDirectory(resolve('plugins/webdeck/host-package'));
 const m=pkg.manifest;
 if(m.id!=='webdeck.bookmarks'||m.version!=='0.1.1'||m.kind!=='native'||m.parent||m.dependencies.length||m.capabilities.length||m.resources.length||Object.keys(m.entrypoints).length!==1||m.entrypoints.ui!=='dist/index.html'||pkg.files.length!==1||pkg.files[0].path!==m.entrypoints.ui)throw new RequestError(409,'内置插件清单与可信入口契约不符');
 const manifest=rollback?{...m,version:'0.1.0'}:m;
 const bytes=Buffer.from(JSON.stringify({...pkg,manifest}));
 return {manifest,bytes,sha256:createHash('sha256').update(bytes).digest('hex')};
}
function failure(e:unknown){
 if(e instanceof RequestError)return response({error:e.message},e.status);
 // Only expose expected domain errors; filesystem details stay in the server log.
 const message=e instanceof Error?e.message:'';
 if(/^(plugin already installed|plugin not installed|missing parent:|missing dependency:|dependent plugins block uninstall:|stale uninstall plan;|retained data requires compatible|unsupported runtime, capability|static HTML entrypoint required|store locked;|second confirmation required|stale activation state;|inactive dependencies:|plugin inactive|plugin has no static page|WebDeck upgrade )/.test(message))
   return response({error:message},409);
 console.error('Plugin management error',e);
 return response({error:'插件操作失败：请检查安装包、事务状态和服务日志。'},400);
}
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);
   if(req.nextUrl.searchParams.get('health')==='static')return response(await checkStaticHealth(await storeIdentity(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'))));
   if(req.nextUrl.searchParams.get('health')==='webdeck')return response(await webdeckControl());
   if(req.nextUrl.searchParams.get('builtin')==='catalog'){
     const s=await manager().status(),p=await builtinWebdeck();
     const installed=s.plugins.find(m=>m.id===p.manifest.id);
     return response({token:s.token,entries:businessAppRecipes.map(r=>({id:r.id,name:r.name,mode:r.id===p.manifest.id?'trusted-local-package':'operator-generated',installedVersion:s.plugins.find(m=>m.id===r.id)?.version??null,...(r.id===p.manifest.id?{availableVersion:p.manifest.version,canUpgrade:installed?.version==='0.1.0',canRollback:installed?.version==='0.1.1',rollbackSha256:installed?.version==='0.1.1'?createHash('sha256').update(JSON.stringify({...JSON.parse(p.bytes.toString('utf8')),manifest:{...p.manifest,version:'0.1.0'}})).digest('hex'):null,token:s.token,sha256:p.sha256}:{})}))});
   }
   if(req.nextUrl.searchParams.get('builtin')==='webdeck'){
     const p=await builtinWebdeck(),s=await manager().status(),installed=s.plugins.find(m=>m.id===p.manifest.id);
     return response({id:p.manifest.id,availableVersion:p.manifest.version,installedVersion:installed?.version??null,canUpgrade:installed?.version==='0.1.0',canRollback:installed?.version==='0.1.1',rollbackSha256:installed?.version==='0.1.1'?(await builtinWebdeck(true)).sha256:null,token:s.token,sha256:p.sha256});
   }
   const id=req.nextUrl.searchParams.get('plan');
   if(id!==null){if(id.length>96)throw new RequestError(400,'插件 ID 无效');return response(await manager().plan(id));}
   const view=req.nextUrl.searchParams.get('view');
   if(view!==null){if(view.length>96)throw new RequestError(400,'插件 ID 无效');return response(await manager().preview(view));}
   return response(await manager().status());
 }catch(e){return failure(e);}
}
export async function POST(req:NextRequest){
 try{
   checkLocalRequest(req.headers,true);
   const action=req.nextUrl.searchParams.get('action');
   if(action==='inspect'||action==='install'){
     const bytes=await readBoundedBody(req,LIMITS.documentBytes,'application/octet-stream');
     const sha256=createHash('sha256').update(bytes).digest('hex');
     if(action==='inspect'){
       const p=decodePackage(bytes);return response({manifest:p.manifest,files:p.files.length,bytes:p.files.reduce((n,f)=>n+f.bytes,0),sha256});
     }
     if(req.headers.get('x-lifeos-package-sha256')!==sha256)throw new RequestError(409,'安装包与预览不一致，请重新检查');
     return response(await manager().install(bytes),201);
   }
   if(action==='webdeck-start'||action==='webdeck-stop'){
     const bytes=await readBoundedBody(req,1024,'application/json');
     let v;try{v=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
     if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==1||v.id!=='webdeck.bookmarks')throw new RequestError(400,'服务操作参数无效');
     if(action==='webdeck-start'&&!webdeckEnabled(await manager().status()))throw new RequestError(409,'请先安装并启用网页收藏');
     return response(await webdeckControl(action==='webdeck-start'?'start':'stop'));
   }
   if(action==='builtin-install'){
     // Only a fixed, operator-controlled checkout package; no request-supplied path or command.
     const bytes=await readBoundedBody(req,1024,'application/json');
     let input:unknown;try{input=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
     if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'id')||(input as {id?:unknown}).id!=='webdeck.bookmarks')throw new RequestError(400,'内置插件不可用');
     const p=await builtinWebdeck();
     return response(await manager().install(p.bytes),201);
   }
   if(action==='builtin-upgrade'||action==='builtin-rollback'){
     const bytes=await readBoundedBody(req,1024,'application/json');
     let input:unknown;try{input=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
     if(!input||typeof input!=='object'||Array.isArray(input))throw new RequestError(400,'升级参数无效');
     const v=input as Record<string,unknown>;
     if(Object.keys(v).length!==3||v.id!=='webdeck.bookmarks'||typeof v.token!=='string'||! /^[a-f0-9]{64}$/.test(v.token)||typeof v.sha256!=='string'||! /^[a-f0-9]{64}$/.test(v.sha256))throw new RequestError(400,'升级参数无效');
     const rollback=action==='builtin-rollback';
     const p=await builtinWebdeck(rollback);if(p.sha256!==v.sha256)throw new RequestError(409,'内置包已变化，请刷新');
     return response(await (rollback?manager().rollbackWebdeckRegistration(p.bytes,v.token):manager().upgradeWebdeckRegistration(p.bytes,v.token)));
   }
   if(action==='activate'){
     const {id,enabled,token}=parseActivation(await readBoundedBody(req,16*1024,'application/json'));
     return response(await manager().setEnabled(id,enabled,token));
   }
   if(action==='uninstall'){
     const {id,...decision}=parseDecision(await readBoundedBody(req,16*1024,'application/json'));
     return response(await manager().uninstall(id,decision));
   }
   throw new RequestError(400,'未知插件操作');
 }catch(e){return failure(e);}
}
