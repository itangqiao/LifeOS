import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {observeScheduleSettings,previewDailySchedule,approveDailySchedule} from '@/src/supervisor/kernel-schedule-settings';
import {revokeIntelligenceSchedule} from '@/src/supervisor/kernel-schedule-authority';
import {checkLocalRequest,RequestError,readBoundedBody} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const root=()=>resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
const id='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const uuid=new RegExp('^'+id+'$'),revision=new RegExp('^'+id+':'+id+'$');
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);return json(await observeScheduleSettings(root()));}
 catch(e){if(e instanceof RequestError)return json({error:e.message},e.status);return json({error:'调度状态暂不可读取，请在本机检查。'},503);}
}
export async function POST(req:NextRequest){
 try{
  checkLocalRequest(req.headers,true);
  const body=await readBoundedBody(req,2048,'application/json');
  let raw:unknown;try{raw=JSON.parse(body.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new RequestError(400,'调度参数无效');
  const x=raw as Record<string,unknown>,n=Object.keys(x).length;
  if(x.action==='preview'&&n===1)return json(await previewDailySchedule(root()));
  if(x.action==='approve'&&n===4&&x.confirm==='daily-local-inbox'&&typeof x.revision==='string'&&revision.test(x.revision)&&(x.priorGrantId===null||typeof x.priorGrantId==='string'&&uuid.test(x.priorGrantId)))return json(await approveDailySchedule(root(),x.revision,x.priorGrantId));
  if(x.action==='revoke'&&n===3&&typeof x.grantId==='string'&&uuid.test(x.grantId)&&x.confirm===x.grantId){
   const grant=await revokeIntelligenceSchedule(root(),x.grantId);return json({id:grant.id,state:grant.state});
  }
  throw new RequestError(400,'调度操作或确认无效');
 }catch(e){if(e instanceof RequestError)return json({error:e.message},e.status);return json({error:'调度操作未确认；请刷新状态并检查插件、审批与协调锁。'},409);}
}
