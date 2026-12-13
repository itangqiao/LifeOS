import {constants} from 'node:fs';
import {chmod,mkdir,lstat,open,readFile,readdir,rename,writeFile,rm} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {basename,extname,join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {recoverReadingRuntime,runInstalledReading} from '../../../src/supervisor/builtin-pipe.mjs';
import {FilesystemSupervisor,ReadingRuntimeUnavailable} from '../../../src/supervisor/filesystem.ts';
import {archive,Conflict,ArchiveCapacityExceeded,validateReadingNote,type ReadingNote} from '../archive.ts';
import {parseVideoSource} from '../source.ts';
import {isSupportedMediaFileName,READING_DURATION_LIMIT_ERROR,WHISPER_TIMESTAMP_ERROR,type LocalTranscriptionResult,type TranscriptionProgress} from './transcriber.ts';
import {RequestError} from '../../../src/supervisor/web-policy.ts';

export const MAX_READING_MEDIA_BYTES=512*1024*1024;
const MAX_ACTIVE_RECEIPTS=100, MAX_PENDING_BYTES=24*1024*1024;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type StoredState='uploading'|'queued'|'running'|'completed'|'failed'|'cancelled'|'interrupted'|'pending-save';
export type ReadingTranscriptionState=StoredState|'unconfirmed';
export type ReadingTranscriptionTask={
 schema:1;id:string;revision:string;key:string;sourceUrl:string;title:string;fileName:string;inputName:string;
 state:StoredState;phase:'uploading'|'queued'|'extracting'|'transcribing'|'saving'|'complete'|'recovered';
 progress:number|null;createdAt:string;updatedAt:string;segments?:number;engineVersion?:string;model?:string;error?:string;
};
type TaskReservation={task:ReadingTranscriptionTask;inputPath:string;workDir:string};
type ActiveJob={controller:AbortController;promise:Promise<void>};
type Registry={token:string;jobs:Map<string,ActiveJob>;uploads:Set<string>};
const userCancellation=Symbol('reading transcription cancelled by user');
const globalRegistry=globalThis as typeof globalThis & {__lifeosReadingTranscription?:Registry};
const registry=globalRegistry.__lifeosReadingTranscription??=( {token:randomUUID(),jobs:new Map<string,ActiveJob>(),uploads:new Set<string>()} );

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
 return {root,tasks:join(root,'tasks'),history:join(root,'history'),work:join(root,'work'),lock:join(root,'active.lock')};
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
 const p=await ensurePaths(notesDir);let target=join(p.tasks,id+'.json');
 let stat;
 try{stat=await lstat(target);}catch(e){
  if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
  try{const h=await lstat(p.history);if(!h.isDirectory()||h.isSymbolicLink()||!uid(h)||(h.mode&0o077)!==0)throw Error('unsafe receipt history');
   target=join(p.history,id+'.json');stat=await lstat(target);
  }catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')throw new ReadingTaskMissing();throw error;}
 }
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!uid(stat)||(stat.mode&0o077)!==0||stat.size>64*1024)throw Error('unsafe transcription receipt');
 const value=JSON.parse(await readFile(target,'utf8')) as ReadingTranscriptionTask;
 if(value.schema!==1||value.id!==id||!uuid.test(value.id)||typeof value.revision!=='string'||
    typeof value.key!=='string'||typeof value.sourceUrl!=='string'||typeof value.title!=='string'||
    typeof value.fileName!=='string'||typeof value.inputName!=='string'||
    !['uploading','queued','running','completed','failed','cancelled','interrupted','pending-save'].includes(value.state)||
    !['uploading','queued','extracting','transcribing','saving','complete','recovered'].includes(value.phase)||
    !(value.progress===null||(Number.isInteger(value.progress)&&value.progress>=0&&value.progress<=100)))
  throw Error('invalid transcription receipt');
 return value;
}
async function writeLock(notesDir:string,id:string,revision:string){
 const p=await ensurePaths(notesDir);
 await mkdir(p.lock,{mode:0o700});
 try{await writeFile(join(p.lock,'owner.json'),JSON.stringify({id,revision,pid:process.pid,token:registry.token}),{mode:0o600,flag:'wx',flush:true});}
 catch(e){await rm(p.lock,{recursive:true,force:true});throw e;}
}
type LockOwner={id?:string;revision?:string;pid?:number;token?:string};
async function inspectLock(notesDir:string):Promise<LockOwner&{path:string;exists:boolean}>{
 const p=await ensurePaths(notesDir);
 let stat;
 try{stat=await lstat(p.lock);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {path:p.lock,exists:false};throw e;}
 if(!stat.isDirectory()||stat.isSymbolicLink()||!uid(stat)||(stat.mode&0o077)!==0)throw Error('unsafe transcription lock');
 const ownerPath=join(p.lock,'owner.json');
 try{
  const ownerStat=await lstat(ownerPath);
  if(!ownerStat.isFile()||ownerStat.isSymbolicLink()||ownerStat.nlink!==1||!uid(ownerStat)||(ownerStat.mode&0o077)!==0)throw Error('unsafe transcription lock owner');
  const owner=JSON.parse(await readFile(ownerPath,'utf8')) as LockOwner;
  return {path:p.lock,exists:true,revision:owner.revision,pid:owner.pid,token:owner.token,id:typeof owner.id==='string'?owner.id:undefined};
 }catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT'||e instanceof SyntaxError)return {path:p.lock,exists:true};throw e;}
}
// The worker marker alone cannot cover uploads or the gap before spawn.
function ownerStopped(lock:LockOwner){
 const {pid,token}=lock;
 if(typeof token!=='string'||!uuid.test(token)||typeof pid!=='number'||!Number.isSafeInteger(pid)||pid<=0)return false;
 if(pid===process.pid)return token===registry.token;
 if(process.platform==='win32')return false;
 try{process.kill(pid,0);return false;}
 catch(error){return (error as NodeJS.ErrnoException).code==='ESRCH';}
}
async function assertReservation(dir:string,revision:string,task:ReadingTranscriptionTask){
 const lock=await inspectLock(dir);
 if(lock.id!==task.id||task.revision!==revision||lock.revision!==revision||lock.pid!==process.pid||lock.token!==registry.token)
  throw new ReadingTaskUnconfirmed('任务锁或安装版本已变更，请人工检查。');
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
async function exists(path:string){
 try{await lstat(path);return true;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return false;throw e;}
}
// Called with the installation/catalog lock held. Archive receipt bytes rather
// than delete history. Keep any live, uncertain or residual-work task in place.
async function makeReceiptRoom(dir:string){
 const p=await ensurePaths(dir),names=(await readdir(p.tasks)).filter(name=>name.endsWith('.json'));
 if(names.some(name=>!uuid.test(name.slice(0,-5))))throw Error('invalid transcription receipt name');
 const rows=await Promise.all(names.map(name=>readTask(dir,name.slice(0,-5))));
 if(rows.some(row=>!['completed','failed','cancelled','interrupted'].includes(row.state)))
  throw new ReadingTaskBusy('已有转写任务或待保存结果，请先处理。');
 if(rows.length<MAX_ACTIVE_RECEIPTS)return;
 rows.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));
 await privateDirectory(p.history);
 let count=rows.length;
 for(const row of rows){
  if(count<MAX_ACTIVE_RECEIPTS)break;
  if(await exists(join(p.work,row.id)))continue;
  const target=join(p.history,row.id+'.json');
  if(await exists(target))throw Error('receipt history collision');
  await rename(join(p.tasks,row.id+'.json'),target);count--;
 }
 if(count>=MAX_ACTIVE_RECEIPTS)throw new ReadingTaskBusy('任务收据含待清理记录，请先检查任务状态。');
}

type PendingNote=Omit<ReadingNote,'savedAt'>;
type PendingPayload={schema:1;id:string;revision:string;note:PendingNote;sha256:string};
async function pendingDirectory(dir:string,id:string){
 if(!uuid.test(id))throw new ReadingTaskMissing();
 const p=await ensurePaths(dir),target=join(p.work,id);
 const stat=await lstat(target);
 if(!stat.isDirectory()||stat.isSymbolicLink()||!uid(stat)||(stat.mode&0o077)!==0)throw Error('unsafe transcription work directory');
 return target;
}
function pendingDigest(note:PendingNote){return createHash('sha256').update(JSON.stringify(note)).digest('hex');}
async function readPending(dir:string,task:ReadingTranscriptionTask):Promise<PendingNote|null>{
 let target:string,stat;
 try{target=join(await pendingDirectory(dir,task.id),'pending-save.json');stat=await lstat(target);}
 catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!uid(stat)||(stat.mode&0o077)!==0||stat.size>MAX_PENDING_BYTES)throw Error('unsafe pending transcription');
 const data=JSON.parse(await readFile(target,'utf8')) as PendingPayload;
 if(data.schema!==1||data.id!==task.id||data.revision!==task.revision||!data.note||pendingDigest(data.note)!==data.sha256)
  throw Error('invalid pending transcription');
 const note=validateReadingNote(data.note);
 if(note.sourceKind!=='whisper'||note.key!==task.key||note.sourceUrl!==task.sourceUrl||note.title!==task.title||note.fileName!==task.fileName)
  throw Error('pending transcription identity mismatch');
 // Keep the checkpoint's exact original payload for archive validation.
 return data.note;
}
async function writePending(dir:string,task:ReadingTranscriptionTask,result:LocalTranscriptionResult){
 const work=await pendingDirectory(dir,task.id),target=join(work,'pending-save.json'),temp=join(work,randomUUID()+'.tmp');
 const note=validateReadingNote({sourceKind:'whisper',sourceUrl:task.sourceUrl,title:task.title,fileName:task.fileName,
  segments:result.segments,transcription:{engine:result.engine,engineVersion:result.engineVersion,model:result.model}});
 const payload:PendingPayload={schema:1,id:task.id,revision:task.revision,note,sha256:pendingDigest(note)};
 const bytes=Buffer.from(JSON.stringify(payload));if(bytes.length>MAX_PENDING_BYTES)throw Error('pending transcription too large');
 if(await exists(target))throw Error('pending transcription already exists');
 try{await writeFile(temp,bytes,{mode:0o600,flag:'wx',flush:true});await rename(temp,target);}
 finally{await rm(temp,{force:true});}
}
async function discardCheckpointMedia(dir:string,task:ReadingTranscriptionTask){
 // Only called once the validated checkpoint exists; do not remove its directory.
 const work=await pendingDirectory(dir,task.id);
 for(const name of ['input'+extname(task.fileName).toLowerCase(),'audio.wav','transcript.srt']){
  try{await rm(join(work,name),{force:true});}catch{/* retained for final cleanup */}
 }
}
function samePending(existing:ReadingNote,note:PendingNote){
 const {savedAt:_,...actual}=existing;
 return JSON.stringify(actual)===JSON.stringify(validateReadingNote(note));
}
async function completeSavedTask(dir:string,task:ReadingTranscriptionTask,existing:ReadingNote){
 const done:ReadingTranscriptionTask={...task,state:'completed',phase:'complete',progress:100,segments:existing.segments?.length??0,
  engineVersion:existing.transcription?.engineVersion,model:existing.transcription?.model,error:undefined,updatedAt:new Date().toISOString()};
 await writeTask(dir,done);
 try{await removeWorkDir(dir,task.id);await releaseLock(dir,task.id);}
 catch{const warning={...done,error:'转写已完成，临时文件清理待检查。'};await writeTask(dir,warning);return warning;}
 return done;
}
async function savePending(dir:string,revision:string,task:ReadingTranscriptionTask,note:PendingNote){
 const lock=await inspectLock(dir);
 if(lock.id!==task.id||lock.revision!==revision||revision!==task.revision)throw new ReadingTaskUnconfirmed('任务锁或安装版本已变更，保留结果等待人工检查。');
 let saved:ReadingNote;
 try{
  const shelf=await archive(dir,revision),existing=shelf.rows.find(row=>row.key===task.key);
  if(existing){
   if(!samePending(existing,note))throw new Conflict();
   saved=existing;
  }else{
   const next=await archive(dir,revision,{...note,confirmed:true,revision});
   saved=next.rows[0];
  }
 }catch(error){
  const pending:ReadingTranscriptionTask={...task,state:'pending-save',phase:'saving',progress:100,
   error:error instanceof ArchiveCapacityExceeded?'资料库已达 24 MiB 上限，逐字稿已保留，腾出容量后仅重试保存。':
    error instanceof Conflict?'资料已存在或发生冲突，逐字稿已保留，请核对后仅重试保存。':
    '逐字稿已保留，归档失败，请检查资料库或存储权限后仅重试保存。',updatedAt:new Date().toISOString()};
  await writeTask(dir,pending);
  await discardCheckpointMedia(dir,task);
  return pending;
 }
 // Archive commit is authoritative. A receipt write failure must leave the
 // checkpoint intact so a later read can reconcile the exact saved content.
 return completeSavedTask(dir,task,saved);
}
export async function retryReadingSave(store:FilesystemSupervisor,id:string){
 if(registry.jobs.has(id)||registry.uploads.has(id))throw new ReadingTaskBusy('任务仍在运行，请稍候。');
 return store.withReadingNotes(async(dir,revision,openRuntime)=>{
  const task=await readTask(dir,id);
  await openRuntime(task.revision);
  if(task.state==='completed')return finalizeCommittedTask(dir,revision,task);
  if(task.state!=='pending-save')throw new ReadingTaskUnconfirmed('请先确认中断进程已停止。');
  const note=await readPending(dir,task);
  if(!note)throw new ReadingTaskUnconfirmed('待保存结果缺失，请检查私有存储。');
  return savePending(dir,revision,task,note);
 });
}
async function updateTask(store:FilesystemSupervisor,id:string,revision:string,patch:Partial<ReadingTranscriptionTask>){
 return store.withReadingNotes(async(dir,currentRevision)=>{
  if(currentRevision!==revision)throw Error('reading installation changed');
  const current=await readTask(dir,id),next={...current,...patch,updatedAt:new Date().toISOString()};
  await assertReservation(dir,revision,current);
  await writeTask(dir,next);return next;
 });
}
function safeTaskError(error:unknown){
 const message=error instanceof Error?error.message:'';
 if(message.includes('cancelled'))return '任务已取消。';
 if(message.includes('timed out'))return '本机转写超时，请缩短素材或选择更轻量的模型。';
 if(message.includes('尚未配置')||message===READING_DURATION_LIMIT_ERROR||message===WHISPER_TIMESTAMP_ERROR)return message;
 if(message.includes('FFmpeg')||message.includes('音轨'))return '音轨提取失败，请确认媒体文件包含音轨且格式受支持。';
 if(message.includes('模型'))return 'Whisper 模型加载失败，请检查模型文件路径和完整性。';
 if(message.includes('transcription directory')||message.includes('permission'))return '本机任务目录权限异常。';
 return '本机转写失败，请检查 FFmpeg、whisper.cpp、模型和素材文件。';
}

export async function reserveReadingTranscription(store:FilesystemSupervisor,metadata:{sourceUrl:string;title:string;fileName:string}):Promise<TaskReservation>{
 const source=parseVideoSource(metadata.sourceUrl);
 const title=metadata.title.trim();
 if(!title||title.length>240||!isSupportedMediaFileName(metadata.fileName))throw new Error('invalid transcription metadata');
 return store.withReadingNotes(async(dir,revision,openRuntime)=>{
  await openRuntime(revision);
  const shelf=await archive(dir,revision);
  if(shelf.rows.some((row:ReadingNote)=>row.key===source.key))throw new Conflict();
  const p=await ensurePaths(dir);
  try{await lstat(p.lock);throw new ReadingTaskBusy('已有转写任务、待保存结果或待恢复任务。');}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  await makeReceiptRoom(dir);
  const id=randomUUID(),workDir=join(p.work,id),inputName='input'+extname(metadata.fileName).toLowerCase(),inputPath=join(workDir,inputName);
  const now=new Date().toISOString();
  const task:ReadingTranscriptionTask={schema:1,id,revision,key:source.key,sourceUrl:source.url,title,fileName:metadata.fileName,
   inputName,state:'uploading',phase:'uploading',progress:0,createdAt:now,updatedAt:now};
  try{
   await writeTask(dir,task);
   await privateDirectory(workDir);
   await writeLock(dir,id,revision);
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
  await store.withReadingNotes(async(dir,revision,openRuntime)=>{
   const task=await readTask(dir,id);
   if(task.state!=='uploading'||workDir!==join(paths(dir).work,id))return;
   await assertReservation(dir,revision,task);
   await openRuntime(task.revision);
   await writeTask(dir,{...task,state:'failed',phase:'complete',error:'媒体上传中断。',updatedAt:new Date().toISOString()});
   await rm(workDir,{recursive:true,force:true});await releaseLock(dir,id);
  });
 }catch{/* installation changed: keep the lock and receipt for explicit recovery */}
}
// Retry only failure to acquire the catalog lock. Never
// replay a callback that entered the protected section or remove a stale lock.
async function settleWithReadingNotes(store:FilesystemSupervisor,fn:(dir:string,revision:string,openRuntime:(expectedRevision:string)=>Promise<unknown>)=>Promise<void>){
 const delays=[20,40,80,160,200];
 for(let attempt=0;;attempt++){
  let entered=false;
  try{return await store.withReadingNotes((dir,revision,openRuntime)=>{entered=true;return fn(dir,revision,openRuntime);});}
  catch(error){
   if(entered||attempt>=delays.length||!(error instanceof Error)||
      error.message!=='store locked; catalog write coordination active or stale; inspect before recovery')throw error;
   await delay(delays[attempt]);
  }
 }
}
async function runTask(store:FilesystemSupervisor,task:ReadingTranscriptionTask,workDir:string,controller:AbortController){
 let progressQueue=Promise.resolve(),progressError:unknown,resultReady=false;
 try{
  // Bind execution to this reservation, but never wait for a worker under the catalog lock.
  const snapshot=await store.withReadingNotes(async(dir,revision,openRuntime)=>{
   const current=await readTask(dir,task.id);
   await assertReservation(dir,revision,current);
   if(current.state!=='queued'||task.revision!==revision||
      current.inputName!==task.inputName||workDir!==join(paths(dir).work,task.id))
    throw new ReadingTaskUnconfirmed('任务锁或安装版本已变更，请人工检查。');
   const runtime=await openRuntime(task.revision);
   await writeTask(dir,{...current,state:'running',phase:'extracting',progress:null,updatedAt:new Date().toISOString()});
   return runtime;
  });
  const onProgress=(progress:TranscriptionProgress)=>{
   progressQueue=progressQueue.then(async()=>{
    if(progressError||controller.signal.aborted)return;
    await updateTask(store,task.id,task.revision,{state:'running',phase:progress.phase,progress:progress.percent});
   }).catch(error=>{progressError=error;controller.abort();});
  };
  const result=await runInstalledReading(snapshot,workDir,task.inputName,onProgress,controller.signal);
  resultReady=true;
  await progressQueue;
  // If the progress observer failed after the engine produced a valid result,
  // preserve it but defer archive writes to an explicit save retry.
  await settleWithReadingNotes(store,async(dir,revision,openRuntime)=>{
   if(revision!==task.revision)throw Error('reading installation changed');
   const current=await readTask(dir,task.id);
   await assertReservation(dir,revision,current);
   if(current.state!=='running')throw new ReadingTaskUnconfirmed('任务状态已变更，请人工检查。');
   await openRuntime(task.revision);
   await writePending(dir,current,result);
   const pending:ReadingTranscriptionTask={...current,state:'pending-save',phase:'saving',progress:100,
    error:'转写结果已保留，等待保存。',updatedAt:new Date().toISOString()};
   await writeTask(dir,pending);
   if(controller.signal.aborted||progressError){await discardCheckpointMedia(dir,pending);return;}
   const note=await readPending(dir,pending);
   if(!note)throw Error('pending transcription missing');
   await savePending(dir,revision,pending,note);
  });
 }catch(error){
  // Drain already-started progress updates before persisting a terminal receipt.
  await progressQueue;
  if(error instanceof ReadingTaskUnconfirmed||error instanceof ReadingRuntimeUnavailable||
     (error as NodeJS.ErrnoException|null)?.code==='READING_EXIT_UNCONFIRMED')return;
  // Once the engine has returned a validated result, never destructively
  // finalize on catalog, checkpoint, disk or receipt failure. Even if the
  // checkpoint could not be written, keep the original SRT for inspection.
  if(resultReady){console.warn('reading transcription result retained; finalization requires inspection');return;}
  try{
   await settleWithReadingNotes(store,async(dir,revision,openRuntime)=>{
    if(revision!==task.revision)throw Error('reading installation changed');
    const current=await readTask(dir,task.id);
    await assertReservation(dir,revision,current);
    if(current.state!=='running'||current.phase==='saving')return;
    await openRuntime(task.revision);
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
 if(task.revision!==revision||registry.jobs.has(task.id)||registry.uploads.has(task.id))return task;
 if(task.state==='completed'){
  const lock=await inspectLock(dir);if(lock.id!==task.id||lock.revision!==revision)return task;
  const note=await readPending(dir,task);
  let existing:ReadingNote|undefined;
  try{existing=(await archive(dir,revision)).rows.find(row=>row.key===task.key);}catch{return task;}
  // If the checkpoint has already been removed, the durable completed receipt
  // plus the exact lock owner and archive identity authorize cleanup only.
  if(!existing||existing.sourceKind!=='whisper'||(note?!samePending(existing,note):
   existing.title!==task.title||existing.fileName!==task.fileName||existing.segments?.length!==task.segments||
   existing.transcription?.engineVersion!==task.engineVersion||existing.transcription?.model!==task.model))return task;
  return completeSavedTask(dir,task,existing);
 }
 if(task.state==='pending-save'){
  const note=await readPending(dir,task);if(!note)return task;
  let existing:ReadingNote|undefined;
  try{existing=(await archive(dir,revision)).rows.find(row=>row.key===task.key);}catch{return task;}
  if(existing&&samePending(existing,note)){
   const lock=await inspectLock(dir);if(lock.id!==task.id||lock.revision!==revision)return task;
   return completeSavedTask(dir,task,existing);
  }
  return task;
 }
 if(task.state!=='running'||task.phase!=='saving')return task;
 const shelf=await archive(dir,revision),existing=shelf.rows.find(row=>row.key===task.key&&row.sourceKind==='whisper');
 if(!existing)return task;
 const done={...task,state:'completed' as const,phase:'complete' as const,progress:100,segments:existing.segments?.length??0,
  engineVersion:existing.transcription?.engineVersion,model:existing.transcription?.model,updatedAt:new Date().toISOString()};
 await writeTask(dir,done);await removeWorkDir(dir,task.id);await releaseLock(dir,task.id);return done;
}
// An old receipt remains readable even without a trusted runtime. Active
// states require explicit recovery, never inferred worker exit on a GET.
async function canReconcile(task:ReadingTranscriptionTask,openRuntime:(revision:string)=>Promise<unknown>){
 if(task.state!=='completed'&&task.state!=='pending-save')return false;
 try{await openRuntime(task.revision);return true;}
 catch(error){if(error instanceof ReadingRuntimeUnavailable)return false;throw error;}
}
// HTTP cancellation must authorize the durable receipt before signalling
// the in-process job. Never await worker shutdown while holding the catalog.
export async function requestReadingCancellation(store:FilesystemSupervisor,id:string){
 return store.withReadingNotes(async(dir,revision)=>{
  const task=await readTask(dir,id);
  if(task.revision!==revision)throw new ReadingTaskUnconfirmed('安装版本已变更，请刷新后重试。');
  const job=registry.jobs.get(id);
  if(job&&(task.state==='queued'||task.state==='running')){
   await assertReservation(dir,revision,task);
   if(registry.jobs.get(id)!==job)throw new ReadingTaskUnconfirmed('任务状态已变更，请刷新后重试。');
   job.controller.abort(userCancellation);
   return {task,accepted:true};
  }
  if(!registry.uploads.has(id)&&['uploading','queued','running'].includes(task.state))
   throw new ReadingTaskUnconfirmed('任务进程状态未知；请检查活动监视器后执行恢复。');
  return {task,accepted:false};
 });
}
export async function getReadingTranscription(store:FilesystemSupervisor,id:string){
 return store.withReadingNotes(async(dir,revision,openRuntime)=>{
  let task=await readTask(dir,id);
  if(await canReconcile(task,openRuntime))task=await finalizeCommittedTask(dir,revision,task);
  const active=registry.jobs.has(id)||registry.uploads.has(id);
  return !active&&['uploading','queued','running'].includes(task.state)?{...task,state:'unconfirmed' as const}:task;
 });
}
export async function listReadingTranscriptions(store:FilesystemSupervisor){
 return store.withReadingNotes(async(dir,revision,openRuntime)=>{
  const p=await ensurePaths(dir),names=(await readdir(p.tasks)).filter(name=>name.endsWith('.json')&&uuid.test(name.slice(0,-5)));
  const rows=await Promise.all(names.map(name=>readTask(dir,name.slice(0,-5))));
  rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  if(!rows.length)return null;
  let task:Omit<ReadingTranscriptionTask,'state'>&{state:ReadingTranscriptionState}=rows[0];
  if(await canReconcile(rows[0],openRuntime))task=await finalizeCommittedTask(dir,revision,rows[0]);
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
 return store.withReadingNotes(async(dir,revision,openRuntime)=>{
  let task=await readTask(dir,id);
  if(!['uploading','queued','running'].includes(task.state))throw new Error('当前任务无需恢复。');
  const lock=await inspectLock(dir);
  if(lock.id!==id||task.revision!==revision||lock.revision!==revision||!ownerStopped(lock)||registry.jobs.has(id)||registry.uploads.has(id))
   throw new ReadingTaskUnconfirmed('无法确认任务来源、安装版本或宿主已停止，请人工检查。');
  const snapshot=await openRuntime(task.revision,true);
  try{await recoverReadingRuntime(snapshot);}
  catch{throw new ReadingTaskUnconfirmed('无法确认转写进程已停止，已保留任务和临时文件。');}
  task=await finalizeCommittedTask(dir,revision,task);
  if(task.state==='completed')return task;
  const note=await readPending(dir,task);
  if(note){
   if(lock.id!==id||task.revision!==revision)throw new ReadingTaskUnconfirmed('任务锁或安装版本已变更，保留结果等待人工检查。');
   const pending:ReadingTranscriptionTask={...task,state:'pending-save',phase:'saving',progress:100,error:'转写结果已保留，请仅重试保存。',updatedAt:new Date().toISOString()};
   await writeTask(dir,pending);await discardCheckpointMedia(dir,pending);return pending;
  }
  if(await exists(join((await ensurePaths(dir)).work,id,'transcript.srt')))
   throw new ReadingTaskUnconfirmed('发现尚未确认的转写文件，已保留，请人工检查后处理。');
  await removeWorkDir(dir,id);
  const recovered={...task,state:'interrupted' as const,phase:'recovered' as const,progress:null,
   error:'已由用户确认进程停止，残留临时文件已清理。',updatedAt:new Date().toISOString()};
  await writeTask(dir,recovered);
  if(lock.exists)await rm(lock.path,{recursive:true,force:true});
  return recovered;
 });
}
