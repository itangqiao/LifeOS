import {NextRequest,NextResponse} from 'next/server';
import {FilesystemSupervisor,ReadingRuntimeUnavailable} from '@/src/supervisor/filesystem';
import {checkLocalRequest,readBoundedBody,RequestError} from '@/src/supervisor/web-policy';
import {
 ReadingTaskBusy,ReadingTaskMissing,ReadingTaskUnconfirmed,getReadingTranscription,
 cancelReadingTranscription,recoverReadingTranscription,retryReadingSave
} from './transcription';

const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const store=()=>new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store',undefined,undefined,500);
function guard(req:NextRequest,write:boolean){
 checkLocalRequest(req.headers,write);
 if(req.nextUrl.search||req.headers.get('sec-fetch-site')!=='same-origin'||req.headers.get('x-lifeos-reading')!=='1')
  throw new RequestError(403,'请从本机知识精读页面访问');
}
function errorResponse(error:unknown){
 if(error instanceof ReadingRuntimeUnavailable)return json({error:'无法验证转写程序，请在插件管理中使用内置安装，保留原有资料。'},409);
 if(error instanceof RequestError)return json({error:error.message},error.status);
 if(error instanceof ReadingTaskMissing)return json({error:'转写任务不存在。'},404);
 if(error instanceof ReadingTaskBusy||error instanceof ReadingTaskUnconfirmed)return json({error:error.message},409);
 if(error instanceof Error&&error.message==='reading installation inactive')return json({error:'请先启用兼容版本的知识精读。'},403);
 return json({error:'本机转写任务不可用，请检查任务状态和插件存储。'},503);
}
type Context={params:Promise<{id:string}>};
export async function GET(req:NextRequest,context:Context){
 try{guard(req,false);const {id}=await context.params;return json({task:await getReadingTranscription(store(),id)});}
 catch(error){
  if(error instanceof Error&&error.message==='store locked; catalog write coordination active or stale; inspect before recovery')return json({error:'任务状态正在更新，请稍后重试。'},409);
  return errorResponse(error);
 }
}
export async function DELETE(req:NextRequest,context:Context){
 try{
  guard(req,true);const {id}=await context.params;
  const accepted=await cancelReadingTranscription(id);
  if(!accepted){
   const task=await getReadingTranscription(store(),id);
   if(task.state==='unconfirmed')throw new ReadingTaskUnconfirmed('任务进程状态未知；请检查活动监视器后执行恢复。');
   return json({task});
  }
  return json({task:await getReadingTranscription(store(),id)},202);
 }catch(error){return errorResponse(error);}
}
export async function POST(req:NextRequest,context:Context){
 try{
  guard(req,true);const {id}=await context.params;
  const bytes=await readBoundedBody(req,1024,'application/json');
  let value:unknown;try{value=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'恢复确认参数无效');}
  if(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===1&&
     (value as Record<string,unknown>).retrySave===true)return json({task:await retryReadingSave(store(),id)});
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1||
     (value as Record<string,unknown>).confirmedStopped!==true)throw new RequestError(400,'必须明确确认本机转写进程已经停止。');
  return json({task:await recoverReadingTranscription(store(),id,true)});
 }catch(error){return errorResponse(error);}
}
