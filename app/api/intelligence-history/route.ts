import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {HistoryDayInvalid,HistoryInactive,observeIntelligenceHistory,selectIntelligenceDay} from '@/src/supervisor/intelligence-history-view';
import {checkLocalRequest,RequestError} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{
  checkLocalRequest(req.headers,false);
  const now=new Date(),day=selectIntelligenceDay(req.nextUrl.searchParams,now);
  return json(await observeIntelligenceHistory(resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store'),day,now));
 }catch(e){
  if(e instanceof RequestError)return json({error:e.message},e.status);
  if(e instanceof HistoryDayInvalid)return json({error:'需要唯一有效的北京时间观测日，禁止未来日期'},400);
  if(e instanceof HistoryInactive)return json({error:'AI 情报插件未启用'},403);
  return json({error:'历史档案暂不可读取，请稍后刷新并核查本机档案。'},503);
 }
}
