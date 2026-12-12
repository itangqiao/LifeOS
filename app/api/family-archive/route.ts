import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {FamilyInput,FamilyConflict,observeFamilyArchive,familyArchiveOperation} from '@/src/supervisor/family-archive-host';
import {FamilyResourceError} from '@/plugins/family-graph/src/resource-port';
import {checkLocalRequest,readBoundedBody,RequestError} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const root=()=>resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function failure(e:unknown){
 if(e instanceof RequestError)return json({error:e.message},e.status);
 if(e instanceof Error&&e.message==='family installation inactive')return json({error:'家谱插件未启用或版本不兼容'},403);
 if(e instanceof FamilyInput)return json({error:'家谱参数、编辑或加密备份校验失败'},400);
 if(e instanceof FamilyConflict||e instanceof FamilyResourceError)return json({error:'家谱版本冲突或操作未确认，请重新读取档案，勿自动重试'},409);
 return json({error:'家谱私有档案暂不可用，请检查本机存储与锁'},503);
}
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);if(req.nextUrl.search)throw new RequestError(400,'不支持自定义家谱路径');return json(await observeFamilyArchive(root()));}
 catch(e){return failure(e);}
}
export async function POST(req:NextRequest){
 try{
  checkLocalRequest(req.headers,true);if(req.nextUrl.search)throw new RequestError(400,'不支持自定义家谱路径');
  const bytes=await readBoundedBody(req,544*1024,'application/json');
  let raw:unknown;try{raw=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
  return json(await familyArchiveOperation(root(),raw));
 }catch(e){return failure(e);}
}
