import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {observeKernelTasks,planIntelligenceTask,runIntelligenceTask,requestIntelligenceTaskCancellation} from '@/src/supervisor/kernel-intelligence-task';
import {checkLocalRequest,RequestError,readBoundedBody} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{
  checkLocalRequest(req.headers,false);
  return json(await observeKernelTasks(resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store')));
 }catch(e){
  if(e instanceof RequestError)return json({error:e.message},e.status);
  return json({error:'任务记录暂不可读取，请在本机检查。'},503);
 }
}

export async function POST(req:NextRequest){
 try{
  checkLocalRequest(req.headers,true);
  // Only the directly accessed local Shell origin is supported. This is
  // operator-local trust, not multiuser authentication or proxy exposure.
  const body=await readBoundedBody(req,2048,'application/json');
  let raw:unknown;try{raw=JSON.parse(body.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new RequestError(400,'任务参数无效');
  const x=raw as Record<string,unknown>,root=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
  const keys=Object.keys(x),hex=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
  if(x.action==='preview'&&keys.length===2&&x.task==='ai.intelligence.refresh')return json(await planIntelligenceTask(root));
  if(x.action==='run'&&keys.length===5&&x.task==='ai.intelligence.refresh'&&x.confirm==='ai.intelligence.refresh'&&typeof x.token==='string'&&hex.test(x.token)&&typeof x.sha256==='string'&&hex.test(x.sha256)){
   const done=await runIntelligenceTask(root,{id:'ai.intelligence',token:x.token,sha256:x.sha256});
   // Don't return page hashes or raw reports from the execution response.
   return json({id:done.id,state:done.state});
  }
  if(x.action==='cancel'&&keys.length===3&&typeof x.id==='string'&&uuid.test(x.id)&&x.confirm===x.id)return json(await requestIntelligenceTaskCancellation(root,x.id));
  throw new RequestError(400,'任务参数或确认无效');
 }catch(e){
  if(e instanceof RequestError)return json({error:e.message},e.status);
  return json({error:'任务操作未确认；请刷新状态并核查插件、任务锁及当前阶段。'},409);
 }
}
