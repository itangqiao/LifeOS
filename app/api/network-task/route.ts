import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {previewNetworkTask,runNetworkTask,observeNetworkTask,cancelNetworkTask} from '@/src/supervisor/kernel-network-task';
import {parseProductRequest} from '@/plugins/network-diagnostics/src/product-probe';
import {checkLocalRequest,readBoundedBody,RequestError} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const root=()=>resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const id=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function fail(e:unknown){return e instanceof RequestError?json({error:e.message},e.status):json({error:'网络任务未确认；请检查插件状态、收据与执行锁。'},409);}
export async function GET(req:NextRequest){
 try{
  checkLocalRequest(req.headers,false);
  const p=req.nextUrl.searchParams,v=p.get('id');
  if([...p.keys()].length!==1||!v||!id.test(v))throw new RequestError(400,'需要准确任务 ID');
  return json(await observeNetworkTask(root(),v));
 }catch(e){return fail(e);}
}
export async function POST(req:NextRequest){
 try{
  checkLocalRequest(req.headers,true);
  if(req.nextUrl.searchParams.size)throw new RequestError(400,'不支持 URL 参数');
  const bytes=await readBoundedBody(req,2048,'application/json');
  let raw:unknown;try{raw=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new RequestError(400,'网络任务参数无效');
  const x=raw as Record<string,unknown>,n=Object.keys(x).length;
  if(x.action==='preview'&&n===2&&Object.hasOwn(x,'request')){
   let request;try{request=parseProductRequest(x.request);}catch{throw new RequestError(400,'固定检测参数无效');}
   return json(await previewNetworkTask(root(),request),201);
  }
  if(n===3&&typeof x.id==='string'&&id.test(x.id)&&x.confirm===x.id){
   if(x.action==='run')return json(await runNetworkTask(root(),x.id));
   if(x.action==='cancel')return json(await cancelNetworkTask(root(),x.id));
  }
  throw new RequestError(400,'网络任务操作或确认无效');
 }catch(e){return fail(e);}
}
