import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {observeKernelTasks} from '@/src/supervisor/kernel-intelligence-task';
import {checkLocalRequest,RequestError} from '@/src/supervisor/web-policy';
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
