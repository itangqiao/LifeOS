import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { FilesystemSupervisor } from '@/src/supervisor/filesystem';
import { decodePackage, LIMITS } from '@/packages/plugin-sdk/src/package';
import { RequestError, checkLocalRequest, readBoundedBody, parseDecision, parseActivation } from '@/src/supervisor/web-policy';
import { checkStaticHealth, storeIdentity } from '@/src/supervisor/service-health';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const manager=()=>new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'),undefined,undefined,500);
const response=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function failure(e:unknown){
 if(e instanceof RequestError)return response({error:e.message},e.status);
 // Only expose expected domain errors; filesystem details stay in the server log.
 const message=e instanceof Error?e.message:'';
 if(/^(plugin already installed|plugin not installed|missing parent:|missing dependency:|dependent plugins block uninstall:|stale uninstall plan;|retained data requires compatible|unsupported runtime, capability|static HTML entrypoint required|store locked;|second confirmation required|stale activation state;|inactive dependencies:|plugin inactive|plugin has no static page)/.test(message))
   return response({error:message},409);
 console.error('Plugin management error',e);
 return response({error:'插件操作失败：请检查安装包、事务状态和服务日志。'},400);
}
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);
   if(req.nextUrl.searchParams.get('health')==='static')return response(await checkStaticHealth(await storeIdentity(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'))));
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
