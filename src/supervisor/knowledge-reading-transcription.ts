import {constants} from 'node:fs';
import {chmod,mkdir,lstat,open,readFile,readdir,rename,writeFile,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {basename,extname,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {FilesystemSupervisor} from './filesystem.ts';
import {archive,Conflict,type ReadingNote} from '../../plugins/knowledge-reading/archive.ts';
import {parseVideoSource} from '../../plugins/knowledge-reading/source.ts';
import {isSupportedMediaFileName,transcribeLocalMedia,READING_DURATION_LIMIT_ERROR,type TranscriptionProgress} from './knowledge-reading-transcriber.ts';
import {RequestError} from './web-policy.ts';

export const MAX_READING_MEDIA_BYTES=512*1024*1024;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type StoredState='uploading'|'queued'|'running'|'completed'|'failed'|'cancelled'|'interrupted';
export type ReadingTranscriptionState=StoredState|'unconfirmed';
export type ReadingTranscriptionTask={
 schema:1;id:string;revision:string;key:string;sourceUrl:string;title:string;fileName:string;inputName:string;
 state:StoredState;phase:'uploading'|'queued'|'extracting'|'transcribing'|'saving'|'complete'|'recovered';
 progress:number|null;createdAt:string;updatedAt:string;segments?:number;engineVersion?:string;model?:string;error?:string;
};
type TaskReservation={task:ReadingTranscriptionTask;inputPath:string;workDir:string};
type ActiveJob={controller:AbortController;promise:Promise<void>};
type Registry={jobs:Map<string,ActiveJob>;uploads:Set<string>};
const userCancellation=Symbol('reading transcription cancelled by user');
const globalRegistry=globalThis as typeof globalThis & {__lifeosReadingTranscription?:Registry};
const registry=globalRegistry.__lifeosReadingTranscription??=( {jobs:new Map<string,ActiveJob>(),uploads:new Set<string>()} );

export class ReadingTaskBusy extends Error {}
export class ReadingTaskMissing extends Error {}
export class ReadingTaskUnconfirmed extends Error {}

function uid(stat:{uid:number}){return typeof process.getuid==='function'&&stat.uid===process.getuid();}
async function privateDirectory(path:string){
 await mkdir(path,{recursive:true,mode:0o700});
 const stat=await lstat(path);
 if(!stat.isDirectory()||stat.isSymbolicLink()||!uid(stat)||(stat.mode&0o077)!==0)throw Error('unsafe transcription directory');
}
function paths(notesDir:string){
 const root=join(notesDir,'transcriptions');
 return {root,tasks:join(root,'tasks'),work:join(root,'work'),lock:join(root,'active.lock')};
}
async function ensurePaths(notesDir:string){
 const p=paths(notesDir);
 await privateDirectory(p.root);await privateDirectory(p.tasks);await privateDirectory(p.work);
 return p;
}
async function writeTask(notesDir:string,task:ReadingTranscriptionTask){
 const p=await ensurePaths(notesDir),target=join(p.tasks,task.id+'.json'),temp=join(p.tasks,randomUUID()+'.tmp');
 const bytes=Buffer.from(JSON.stringify(task));
 if(bytes.length>64*1024)throw Error('transcription receipt too large');
 try{await writeFile(temp,bytes,{mode:0o600,flag:'wx',flush:true});await rename(temp,target);}
 finally{await rm(temp,{force:true});}
}
async function readTask(notesDir:string,id:string):Promise<ReadingTranscriptionTask>{
 if(!uuid.test(id))throw new ReadingTaskMissing();
 const p=await ensurePaths(notesDir),target=join(p.tasks,id+'.json');
 let stat;
 try{stat=await lstat(target);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')throw new ReadingTaskMissing();throw e;}
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!uid(stat)||(stat.mode&0o077)!==0||stat.size>64*1024)throw Error('unsafe transcription receipt');
 const value=JSON.parse(await readFile(target,'utf8')) as ReadingTranscriptionTask;
 if(value.schema!==1||value.id!==id||!uuid.test(value.id)||typeof value.revision!=='string'||
    typeof value.key!=='string'||typeof value.sourceUrl!=='string'||typeof value.title!=='string'||
    typeof value.fileName!=='string'||typeof value.inputName!=='string'||
    !['uploading','queued','running','completed','failed','cancelled','interrupted'].includes(value.state)||
    !['uploading','queued','extracting','transcribing','saving','complete','recovered'].includes(value.phase)||
    !(value.progress===null||(Number.isInteger(value.progress)&&value.progress>=0&&value.progress<=100)))
  throw Error('invalid transcription receipt');
 return value;
}
async function writeLock(notesDir:string,id:string){
 const p=await ensurePaths(notesDir);
 await mkdir(p.lock,{mode:0o700});
 try{await writeFile(join(p.lock,'owner.json'),JSON.stringify({id}),{mode:0o600,flag:'wx',flush:true});}
 catch(e){await rm(p.lock,{recursive:true,force:true});throw e;}
}
async function inspectLock(notesDir:string):Promise<{path:string;exists:boolean;id?:string}>{
 const p=await ensurePaths(notesDir);
 let stat;
 try{stat=await lstat(p.lock);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {path:p.lock,exists:false};throw e;}
 if(!stat.isDirectory()||stat.isSymbolicLink()||!uid(stat)||(stat.mode&0o077)!==0)throw Error('unsafe transcription lock');
 const ownerPath=join(p.lock,'owner.json');
 try{
  const ownerStat=await lstat(ownerPath);
  if(!ownerStat.isFile()||ownerStat.isSymbolicLink()||ownerStat.nlink!==1||!uid(ownerStat)||(ownerStat.mode&0o077)!==0)throw Error('unsafe transcription lock owner');
  const owner=JSON.parse(await readFile(ownerPath,'utf8')) as {id?:string};
  return {path:p.lock,exists:true,id:typeof owner.id==='string'?owner.id:undefined};
 }catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT'||e instanceof SyntaxError)return {path:p.lock,exists:true};throw e;}
}
async function releaseLock(notesDir:string,id:string){
 const lock=await inspectLock(notesDir);
 if(lock.exists&&lock.id===id)await rm(lock.path,{recursive:true,force:true});
}
async function removeWorkDir(notesDir:string,id:string){
 const p=await ensurePaths(notesDir),target=join(p.work,id);
 try{
  const stat=await lstat(target);
  if(!stat.isDirectory()||stat.isSymbolicLink()||!uid(stat)||(stat.mode&0o077)!==0)throw Error('unsafe transcription work directory');
  await rm(target,{recursive:true,force:true});
 }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
}
async function updateTask(store:FilesystemSupervisor,id:string,revision:string,patch:Partial<ReadingTranscriptionTask>){
 return store.withReadingNotes(async(dir,currentRevision)=>{
  if(currentRevision!==revision)throw Error('reading installation changed');
  const current=await readTask(dir,id),next={...current,...patch,updatedAt:new Date().toISOString()};
  await writeTask(dir,next);return next;
 });
}
function safeTaskError(error:unknown){
 const message=error instanceof Error?error.message:'';
 if(message.includes('cancelled'))return '任务已取消。';
 if(message.includes('timed out'))return '本机转写超时，请缩短素材或选择更轻量的模型。';
 if(message.includes('尚未配置')||message===READING_DURATION_LIMIT_ERROR)return message;
 if(message.includes('FFmpeg')||message.includes('音轨'))return '音轨提取失败，请确认媒体文件包含音轨且格式受支持。';
 if(message.includes('模型'))return 'Whisper 模型加载失败，请检查模型文件路径和完整性。';
 if(message.includes('transcription directory')||message.includes('permission'))return '本机任务目录权限异常。';
 return '本机转写失败，请检查 FFmpeg、whisper.cpp、模型和素材文件。';
}

export async function reserveReadingTranscription(store:FilesystemSupervisor,metadata:{sourceUrl:string;title:string;fileName:string}):Promise<TaskReservation>{
 const source=parseVideoSource(metadata.sourceUrl);
 const title=metadata.title.trim();
 if(!title||title.length>240||!isSupportedMediaFileName(metadata.fileName))throw new Error('invalid transcription metadata');
 return store.withReadingNotes(async(dir,revision)=>{
  const shelf=await archive(dir,revision);
  if(shelf.rows.some((row:ReadingNote)=>row.key===source.key))throw new Conflict();
  const p=await ensurePaths(dir);
  const existing=await readdir(p.tasks);
  if(existing.filter(name=>name.endsWith('.json')).length>=100)throw Error('transcription task history capacity exceeded');
  try{await lstat(p.lock);throw new ReadingTaskBusy('已有转写任务或待恢复任务。');}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  const id=randomUUID(),workDir=join(p.work,id),inputName='input'+extname(metadata.fileName).toLowerCase(),inputPath=join(workDir,inputName);
  const now=new Date().toISOString();
  const task:ReadingTranscriptionTask={schema:1,id,revision,key:source.key,sourceUrl:source.url,title,fileName:metadata.fileName,
   inputName,state:'uploading',phase:'uploading',progress:0,createdAt:now,updatedAt:now};
  try{
   await writeTask(dir,task);
   await privateDirectory(workDir);
   await writeLock(dir,id);
   registry.uploads.add(id);
   return {task,inputPath,workDir};
  }catch(e){
   await rm(workDir,{recursive:true,force:true});
   const p2=await ensurePaths(dir);await rm(join(p2.tasks,id+'.json'),{force:true});await releaseLock(dir,id);throw e;
  }
 });
}

export async function writeBoundedReadingUpload(request:Request,target:string):Promise<number>{
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/octet-stream')
  throw new RequestError(415,'媒体上传内容类型不支持');
 const declared=request.headers.get('content-length');
 if(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>MAX_READING_MEDIA_BYTES))
  throw new RequestError(413,'媒体文件超过 512 MiB');
 if(!request.body)throw new RequestError(400,'媒体文件为空');
 const file=await open(target,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
 let reader:ReadableStreamDefaultReader<Uint8Array>;
 try{reader=request.body.getReader();}catch(e){await file.close();await rm(target,{force:true});throw e;}
 let total=0,success=false;
 try{
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;
   if(total>MAX_READING_MEDIA_BYTES){await reader.cancel();throw new RequestError(413,'媒体文件超过 512 MiB');}
   const chunk=Buffer.from(value);let offset=0;
   while(offset<chunk.length){
    const {bytesWritten}=await file.write(chunk,offset,chunk.length-offset,null);
    if(bytesWritten<=0)throw Error('media upload write failed');
    offset+=bytesWritten;
   }
  }
  if(total===0)throw new RequestError(400,'媒体文件为空');
  if(declared!==null&&Number(declared)!==total)throw new RequestError(400,'媒体文件长度校验失败');
  await file.sync();success=true;return total;
 }catch(e){await rm(target,{force:true});throw e;}
 finally{try{await file.close();}finally{reader.releaseLock();if(!success)await rm(target,{force:true});}}
}

export async function queueReadingTranscription(store:FilesystemSupervisor,id:string,revision:string){
 const task=await updateTask(store,id,revision,{state:'queued',phase:'queued',progress:0});registry.uploads.delete(id);return task;
}
export async function failReadingTranscriptionUpload(store:FilesystemSupervisor,id:string,workDir:string){
 registry.uploads.delete(id);
 try{
  await store.withReadingNotes(async(dir,revision)=>{
   const task=await readTask(dir,id);
   await writeTask(dir,{...task,state:'failed',phase:'complete',error:'媒体上传中断。',updatedAt:new Date().toISOString()});
   await rm(workDir,{recursive:true,force:true});await releaseLock(dir,id);
  });
 }catch{/* installation changed: keep the lock and receipt for explicit recovery */}
}
// Retry only failure to acquire the catalog lock. Never
// replay a callback that entered the protected section or remove a stale lock.
async function settleWithReadingNotes(store:FilesystemSupervisor,fn:(dir:string,revision:string)=>Promise<void>){
 const delays=[20,40,80,160,200];
 for(let attempt=0;;attempt++){
  let entered=false;
  try{return await store.withReadingNotes((dir,revision)=>{entered=true;return fn(dir,revision);});}
  catch(error){
   if(entered||attempt>=delays.length||!(error instanceof Error)||
      error.message!=='store locked; catalog write coordination active or stale; inspect before recovery')throw error;
   await delay(delays[attempt]);
  }
 }
}
async function runTask(store:FilesystemSupervisor,task:ReadingTranscriptionTask,workDir:string,controller:AbortController){
 let progressQueue=Promise.resolve(),progressError:unknown;
 try{
  await updateTask(store,task.id,task.revision,{state:'running',phase:'extracting',progress:null});
  const inputPath=join(workDir,task.inputName);
  const onProgress=(progress:TranscriptionProgress)=>{
   progressQueue=progressQueue.then(async()=>{
    if(progressError||controller.signal.aborted)return;
    await updateTask(store,task.id,task.revision,{state:'running',phase:progress.phase,progress:progress.percent});
   }).catch(error=>{progressError=error;controller.abort();});
  };
  const result=await transcribeLocalMedia(inputPath,task.fileName,workDir,onProgress,controller.signal);
  await progressQueue;
  if(progressError)throw progressError;
  await store.withReadingNotes(async(dir,revision)=>{
   if(revision!==task.revision||controller.signal.aborted)throw Error('reading installation changed or task cancelled');
   const current=await readTask(dir,task.id);
   await writeTask(dir,{...current,state:'running',phase:'saving',progress:100,updatedAt:new Date().toISOString()});
   await archive(dir,revision,{sourceKind:'whisper',sourceUrl:task.sourceUrl,title:task.title,fileName:task.fileName,
    segments:result.segments,transcription:{engine:result.engine,engineVersion:result.engineVersion,model:result.model},
    confirmed:true,revision});
   const completed=await readTask(dir,task.id);
   const done={...completed,state:'completed' as const,phase:'complete' as const,progress:100,segments:result.segments.length,
    engineVersion:result.engineVersion,model:result.model,updatedAt:new Date().toISOString()};
   await writeTask(dir,done);
   let cleanupPending=false;
   try{await removeWorkDir(dir,task.id);}catch{cleanupPending=true;}
   try{await releaseLock(dir,task.id);}catch{cleanupPending=true;}
   if(cleanupPending)await writeTask(dir,{...done,error:'转写已完成，临时文件清理待检查。'});
  });
 }catch(error){
  // Drain already-started progress updates before persisting a terminal receipt.
  await progressQueue;
  try{
   await settleWithReadingNotes(store,async(dir,revision)=>{
    if(revision!==task.revision)throw Error('reading installation changed');
    const current=await readTask(dir,task.id);
    if(current.state==='completed')return;
    if(current.phase==='saving'){
     const shelf=await archive(dir,revision),existing=shelf.rows.find(row=>row.key===current.key&&row.sourceKind==='whisper');
     if(existing){
      const done={...current,state:'completed' as const,phase:'complete' as const,progress:100,segments:existing.segments?.length??0,
       engineVersion:existing.transcription?.engineVersion,model:existing.transcription?.model,updatedAt:new Date().toISOString()};
      await writeTask(dir,done);await removeWorkDir(dir,task.id);await releaseLock(dir,task.id);return;
     }
    }
    const cancelled=controller.signal.reason===userCancellation;
    await writeTask(dir,{...current,state:cancelled?'cancelled':'failed',phase:'complete',
     error:cancelled?'任务已取消。':safeTaskError(progressError??error),updatedAt:new Date().toISOString()});
    await removeWorkDir(dir,task.id);await releaseLock(dir,task.id);
   });
  }catch{
   // Permanent contention or a changed installation stays fail-closed.
   console.warn('reading transcription finalization unavailable; receipt retained for explicit recovery');
  }
 }
}
export function launchReadingTranscription(store:FilesystemSupervisor,task:ReadingTranscriptionTask,workDir:string):Promise<void>{
 if(registry.jobs.has(task.id))throw new ReadingTaskBusy('转写任务已经运行。');
 const controller=new AbortController();
 const promise=runTask(store,task,workDir,controller).finally(()=>registry.jobs.delete(task.id));
 registry.jobs.set(task.id,{controller,promise});return promise;
}
async function finalizeCommittedTask(dir:string,revision:string,task:ReadingTranscriptionTask){
 if(task.state!=='running'||task.phase!=='saving'||task.revision!==revision)return task;
 const shelf=await archive(dir,revision),existing=shelf.rows.find(row=>row.key===task.key&&row.sourceKind==='whisper');
 if(!existing)return task;
 const done={...task,state:'completed' as const,phase:'complete' as const,progress:100,segments:existing.segments?.length??0,
  engineVersion:existing.transcription?.engineVersion,model:existing.transcription?.model,updatedAt:new Date().toISOString()};
 await writeTask(dir,done);await removeWorkDir(dir,task.id);await releaseLock(dir,task.id);return done;
}
export async function getReadingTranscription(store:FilesystemSupervisor,id:string){
 return store.withReadingNotes(async(dir,revision)=>{
  let task=await readTask(dir,id);task=await finalizeCommittedTask(dir,revision,task);
  const active=registry.jobs.has(id)||registry.uploads.has(id);
  return !active&&['uploading','queued','running'].includes(task.state)?{...task,state:'unconfirmed' as const}:task;
 });
}
export async function listReadingTranscriptions(store:FilesystemSupervisor){
 return store.withReadingNotes(async(dir,revision)=>{
  const p=await ensurePaths(dir),names=(await readdir(p.tasks)).filter(name=>name.endsWith('.json')&&uuid.test(name.slice(0,-5)));
  const rows=await Promise.all(names.map(name=>readTask(dir,name.slice(0,-5))));
  rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  if(!rows.length)return null;
  let task:Omit<ReadingTranscriptionTask,'state'>&{state:ReadingTranscriptionState}=await finalizeCommittedTask(dir,revision,rows[0]);
  if(!registry.jobs.has(task.id)&&!registry.uploads.has(task.id)&&['uploading','queued','running'].includes(task.state))task={...task,state:'unconfirmed'};
  return task;
 });
}
export async function cancelReadingTranscription(id:string){
 const job=registry.jobs.get(id);
 if(!job)return false;
 job.controller.abort(userCancellation);return true;
}
export async function recoverReadingTranscription(store:FilesystemSupervisor,id:string,confirmedStopped:boolean){
 if(!confirmedStopped)throw new Error('必须确认本机转写进程已经停止。');
 if(registry.jobs.has(id)||registry.uploads.has(id))throw new ReadingTaskBusy('转写进程或上传仍在运行，请等待结束。');
 return store.withReadingNotes(async(dir,revision)=>{
  let task=await readTask(dir,id);
  if(!['uploading','queued','running'].includes(task.state))throw new Error('当前任务无需恢复。');
  task=await finalizeCommittedTask(dir,revision,task);
  if(task.state==='completed')return task;
  const lock=await inspectLock(dir);
  if(lock.id&&lock.id!==id)throw Error('transcription lock owner mismatch');
  await removeWorkDir(dir,id);
  const recovered={...task,state:'interrupted' as const,phase:'recovered' as const,progress:null,
   error:'已由用户确认进程停止，残留临时文件已清理。',updatedAt:new Date().toISOString()};
  await writeTask(dir,recovered);
  if(lock.exists)await rm(lock.path,{recursive:true,force:true});
  return recovered;
 });
}
