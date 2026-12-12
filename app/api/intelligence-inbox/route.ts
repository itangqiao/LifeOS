import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {InboxInactive,observeIntelligenceInbox} from '@/src/supervisor/intelligence-inbox-view';
import {checkLocalRequest,RequestError} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{
  checkLocalRequest(req.headers,false);
  if(req.nextUrl.search)throw new RequestError(400,'不支持自定义收件箱路径或查询参数');
  return json(await observeIntelligenceInbox(resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store')));
 }catch(e){
  if(e instanceof RequestError)return json({error:e.message},e.status);
  if(e instanceof InboxInactive)return json({error:'AI 情报插件未启用'},403);
  return json({error:'收件箱暂不可读取，请稍后刷新并核查本机档案。'},503);
 }
}
