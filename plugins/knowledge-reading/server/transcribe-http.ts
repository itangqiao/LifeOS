import {NextRequest,NextResponse} from 'next/server';
import {FilesystemSupervisor,ReadingRuntimeUnavailable} from '@/src/supervisor/filesystem';
import {checkLocalRequest,RequestError} from '@/src/supervisor/web-policy';
import {parseVideoSource} from '../source';
import {isSupportedMediaFileName,loadLocalTranscriberConfig} from './transcriber';
import {Conflict,InvalidImport} from '../archive';
import {
 MAX_READING_MEDIA_BYTES,ReadingTaskBusy,reserveReadingTranscription,writeBoundedReadingUpload,
 queueReadingTranscription,launchReadingTranscription,failReadingTranscriptionUpload,listReadingTranscriptions
} from './transcription';

const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const store=()=>new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store',undefined,undefined,500);
function metadata(req:NextRequest){
 const raw=req.headers.get('x-lifeos-reading-metadata');
 if(!raw||raw.length>4096)throw new RequestError(400,'本机转写资料参数无效');
 let value:unknown;
 try{value=JSON.parse(decodeURIComponent(raw));}catch{throw new RequestError(400,'本机转写资料参数无效');}
 if(!value||typeof value!=='object'||Array.isArray(value))throw new RequestError(400,'本机转写资料参数无效');
 const row=value as Record<string,unknown>;
 if(Object.keys(row).length!==3||Object.keys(row).some(k=>!['sourceUrl','title','fileName'].includes(k))||
    typeof row.sourceUrl!=='string'||typeof row.title!=='string'||typeof row.fileName!=='string'||
    row.title.trim().length<1||row.title.length>240||!isSupportedMediaFileName(row.fileName))
  throw new RequestError(400,'本机转写资料参数无效');
 try{return {sourceUrl:parseVideoSource(row.sourceUrl).url,title:row.title.trim(),fileName:row.fileName};}
 catch{throw new RequestError(400,'B 站视频地址无效');}
}
function guard(req:NextRequest,write:boolean){
 checkLocalRequest(req.headers,write);
 if(req.nextUrl.search||req.headers.get('sec-fetch-site')!=='same-origin'||req.headers.get('x-lifeos-reading')!=='1')
  throw new RequestError(403,'请从本机知识精读页面访问');
}
function errorResponse(error:unknown){
 if(error instanceof ReadingRuntimeUnavailable)return json({error:'无法验证转写程序，请在插件管理中使用内置安装，保留原有资料。'},409);
 if(error instanceof RequestError)return json({error:error.message},error.status);
 if(error instanceof Conflict||error instanceof ReadingTaskBusy)return json({error:error.message||'已有任务正在运行或等待恢复。'},409);
 if(error instanceof InvalidImport)return json({error:'视频来源或转写资料无效，请检查后重试。'},400);
 if(error instanceof Error&&error.message==='reading installation inactive')return json({error:'请先启用兼容版本的知识精读。'},403);
 return json({error:'本机转写服务暂时不可用，请检查插件状态和本机存储权限。'},503);
}
export async function GET(req:NextRequest){
 try{
  guard(req,false);
  const supervisor=store();
  const task=await listReadingTranscriptions(supervisor);
  // Optional, read-only preflight on the existing guarded endpoint. Never
  // execute a binary, expose configured paths, or accept client paths.
  if(req.headers.get('x-lifeos-reading-environment')!=='1')return json({task});
  const environment=await supervisor.withReadingNotes(async(_dir,revision,openRuntime)=>{
   if(task&&['uploading','queued','running','unconfirmed','pending-save'].includes(task.state))
    return {status:'busy' as const};
   try{await openRuntime(revision);}
   catch(error){if(error instanceof ReadingRuntimeUnavailable)return {status:'runtime-unavailable' as const};throw error;}
   if(!process.env.LIFEOS_FFMPEG_BIN||!process.env.LIFEOS_WHISPER_CLI||!process.env.LIFEOS_WHISPER_MODEL)
    return {status:'missing-config' as const};
   try{await loadLocalTranscriberConfig();return {status:'configured' as const};}
   catch{return {status:'invalid-config' as const};}
  });
  return json({task,environment});
 }catch(error){
  if(error instanceof Error&&error.message==='store locked; catalog write coordination active or stale; inspect before recovery')return json({error:'任务状态正在更新，请稍后重试。'},409);
  return errorResponse(error);
 }
}
export async function POST(req:NextRequest){
 let reservation:Awaited<ReturnType<typeof reserveReadingTranscription>>|undefined;
 const supervisor=store();
 try{
  guard(req,true);
  const details=metadata(req);
  reservation=await reserveReadingTranscription(supervisor,details);
  const declared=req.headers.get('content-length');
  if(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>MAX_READING_MEDIA_BYTES))
   throw new RequestError(413,'媒体文件超过 512 MiB');
  await writeBoundedReadingUpload(req,reservation.inputPath);
  const task=await queueReadingTranscription(supervisor,reservation.task.id,reservation.task.revision);
  void launchReadingTranscription(supervisor,task,reservation.workDir);
  return json({task},202);
 }catch(error){
  if(reservation)await failReadingTranscriptionUpload(supervisor,reservation.task.id,reservation.workDir);
  return errorResponse(error);
 }
}
