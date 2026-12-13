import {spawn} from 'node:child_process';
import {constants} from 'node:fs';
import {chmod,lstat,realpath,open,readFile} from 'node:fs/promises';
import {basename,extname,isAbsolute,join,resolve,sep} from 'node:path';
import {formatTranscriptSegments,parseSubtitleFile,type TranscriptSegment} from '../subtitles.ts';

const MAX_MEDIA_BYTES=512*1024*1024;
const MAX_WAV_BYTES=400*1024*1024;
const MAX_SRT_BYTES=8*1024*1024;
const MAX_MODEL_BYTES=5*1024*1024*1024;
const MAX_DURATION_SECONDS=3*60*60;
const PCM_BYTES_PER_SECOND=16000*2;
// Whisper's timestamp tokens are 20ms apart. Allow at most two ticks at
// the EOF boundary (the verified short sample was 36.1875ms over), then
// normalize to complete PCM milliseconds rather than storing an overrun.
const WHISPER_EOF_TOLERANCE_MS=40;
export const WHISPER_TIMESTAMP_ERROR='Whisper 字幕时间戳超出音频时长，未保存转写结果。';
export const READING_DURATION_LIMIT_ERROR='音频超过 3 小时上限，请先分段后重新提交。';
const SUPPORTED_MEDIA=new Set(['.mp4','.mov','.m4v','.mkv','.webm','.avi','.mp3','.m4a','.wav','.flac','.ogg','.opus','.aac']);
const PROGRESS=/progress\s*=\s*(\d{1,3})%/i;

export type TranscriptionProgress={phase:'extracting'|'transcribing';percent:number|null};
export type LocalTranscriberConfig={ffmpegPath:string;whisperPath:string;modelPath:string;modelName:string};
export type LocalTranscriptionResult={segments:TranscriptSegment[];original:string;engine:'whisper.cpp';engineVersion:string;model:string};
type ProcessOptions={
 cwd:string;timeoutMs:number;maxStdoutBytes?:number;maxStderrBytes?:number;
 captureStdout?:boolean;signal?:AbortSignal;onProgress?:(percent:number)=>void;
};
type ProcessResult={code:number;stdout:string;stderr:string};

function safeAbsolute(path:string,label:string){
 if(typeof path!=='string'||!path||path.length>4096||!isAbsolute(path)||resolve(path)!==path||/[\x00-\x1f\x7f]/.test(path))
  throw Error('invalid '+label+' path');
}
function safeChildPath(path:string,label:string){
 safeAbsolute(path,label);
 if(path===sep)throw Error('invalid '+label+' path');
}
function owned(stat:{uid:number}){
 return typeof process.getuid==='function'&&(stat.uid===process.getuid()||stat.uid===0);
}
async function trustedRegularFile(path:string,label:string,executable:boolean,minBytes=1,maxBytes=MAX_MODEL_BYTES){
 safeAbsolute(path,label);
 const resolved=await realpath(path);
 const stat=await lstat(resolved);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!owned(stat)||(stat.mode&0o022)!==0||
    stat.size<minBytes||stat.size>maxBytes||(executable&&(stat.mode&0o111)===0))
  throw Error('unsafe '+label+' file');
 return resolved;
}
export async function loadLocalTranscriberConfig(env:NodeJS.ProcessEnv=process.env):Promise<LocalTranscriberConfig>{
 if(!env.LIFEOS_FFMPEG_BIN||!env.LIFEOS_WHISPER_CLI||!env.LIFEOS_WHISPER_MODEL)
  throw Error('本机转写尚未配置：请设置 LIFEOS_FFMPEG_BIN、LIFEOS_WHISPER_CLI 和 LIFEOS_WHISPER_MODEL。');
 const [ffmpegPath,whisperPath,modelPath]=await Promise.all([
  trustedRegularFile(env.LIFEOS_FFMPEG_BIN,'ffmpeg',true,1,512*1024*1024),
  trustedRegularFile(env.LIFEOS_WHISPER_CLI,'whisper-cli',true,1,512*1024*1024),
  trustedRegularFile(env.LIFEOS_WHISPER_MODEL,'whisper model',false,8*1024*1024,MAX_MODEL_BYTES)
 ]);
 return {ffmpegPath,whisperPath,modelPath,modelName:basename(modelPath)};
}
export function isSupportedMediaFileName(fileName:string){
 if(typeof fileName!=='string'||!fileName.trim()||fileName.length>180||/[\\/\u0000-\u001f\u007f]/.test(fileName))return false;
 return SUPPORTED_MEDIA.has(extname(fileName).toLowerCase());
}
export function parseWhisperProgress(line:string):number|null{
 const match=PROGRESS.exec(line);
 if(!match)return null;
 const value=Number(match[1]);
 return Number.isInteger(value)?Math.max(0,Math.min(100,value)):null;
}
export function parseWhisperVersion(output:string):string{
 const match=/whisper\.cpp version:\s*([^\s]+)/i.exec(output);
 if(!match||match[1].length>80)throw Error('无法确认 whisper.cpp 版本');
 return match[1];
}
function checkedPath(path:string,label:string){
 safeChildPath(path,label);
}
export function buildFfmpegArgs(inputPath:string,outputPath:string):string[]{
 checkedPath(inputPath,'media input');checkedPath(outputPath,'audio output');
 return ['-nostdin','-hide_banner','-loglevel','error','-xerror','-protocol_whitelist','file',
  '-i',inputPath,'-map','0:a:0','-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',
  // Decode one extra second as an overflow sentinel. Count actual resampled
  // PCM samples, not unreliable container duration or discontinuous PTS.
  '-af','aresample=16000,asetpts=N/SR/TB','-t',String(MAX_DURATION_SECONDS+1),'-f','wav','-n',outputPath];
}
export function buildWhisperArgs(modelPath:string,audioPath:string,outputBase:string):string[]{
 checkedPath(modelPath,'model');checkedPath(audioPath,'audio input');checkedPath(outputBase,'transcript output');
 return ['-m',modelPath,'-f',audioPath,'-l','auto','-t','4','-osrt','-of',outputBase,'-pp'];
}
function childEnvironment(workDir:string):NodeJS.ProcessEnv{
 return {PATH:'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin',HOME:process.env.HOME??'',TMPDIR:workDir,LANG:'C',NODE_ENV:process.env.NODE_ENV??'production'};
}
/** Executes only a caller-selected trusted binary with shell=false and bounded output. */
export function runBoundedProcess(binary:string,args:readonly string[],options:ProcessOptions):Promise<ProcessResult>{
 safeAbsolute(binary,'executable');safeAbsolute(options.cwd,'working directory');
 if(!Number.isInteger(options.timeoutMs)||options.timeoutMs<100||options.timeoutMs>6*60*60*1000||
    !Array.isArray(args)||args.some(a=>typeof a!=='string'||a.length>8192||/[\x00]/.test(a)))
  return Promise.reject(Error('invalid local process plan'));
 if(options.signal?.aborted)return Promise.reject(Error('local process cancelled'));
 const maxOut=options.maxStdoutBytes??4096,maxErr=options.maxStderrBytes??64*1024;
 return new Promise((resolvePromise,rejectPromise)=>{
  const child=spawn(binary,[...args],{cwd:options.cwd,env:childEnvironment(options.cwd),shell:false,windowsHide:true,
   stdio:['ignore',options.captureStdout?'pipe':'ignore','pipe']});
  let settled=false,reason='',stdoutBytes=0,stderrBytes=0,pending='',stdout:Buffer[]=[],stderr:Buffer[]=[];
  let killTimer:NodeJS.Timeout|undefined;
  const timeout=setTimeout(()=>stop('local process timed out'),options.timeoutMs);
  const cleanup=()=>{
   clearTimeout(timeout);if(killTimer)clearTimeout(killTimer);
   options.signal?.removeEventListener('abort',abort);
  };
  const finishError=(error:Error)=>{if(settled)return;settled=true;cleanup();rejectPromise(error);};
  const stop=(message:string)=>{
   if(reason||settled)return;
   reason=message;child.kill('SIGTERM');
   killTimer=setTimeout(()=>child.kill('SIGKILL'),3000);
   killTimer.unref();
  };
  const abort=()=>stop('local process cancelled');
  options.signal?.addEventListener('abort',abort,{once:true});
  child.once('error',()=>finishError(Error('failed to start trusted local process')));
  child.stdout?.on('data',(chunk:Buffer)=>{
   stdoutBytes+=chunk.length;
   if(stdoutBytes>maxOut){stop('local process output limit exceeded');return;}
   stdout.push(Buffer.from(chunk));
  });
  child.stderr?.on('data',(chunk:Buffer)=>{
   stderrBytes+=chunk.length;
   if(stderrBytes>maxErr){stop('local process diagnostic limit exceeded');return;}
   const copy=Buffer.from(chunk);stderr.push(copy);pending+=copy.toString('utf8');
   const lines=pending.split(/\r?\n/);pending=lines.pop()??'';
   if(pending.length>4096)pending=pending.slice(-4096);
   for(const line of lines){
    const progress=parseWhisperProgress(line);
    if(progress!==null&&options.onProgress){
     try{options.onProgress(progress);}catch{stop('progress observer failed');return;}
    }
   }
  });
  child.once('close',(code)=>{
   if(settled)return;
   settled=true;cleanup();
   if(reason){rejectPromise(Error(reason));return;}
   resolvePromise({code:code??1,stdout:Buffer.concat(stdout).toString('utf8'),stderr:Buffer.concat(stderr).toString('utf8')});
  });
 });
}
async function assertPrivateInput(path:string,workDir:string){
 const root=await realpath(workDir),resolved=await realpath(path);
 if(!resolved.startsWith(root+sep))throw Error('media input must stay inside the private task directory');
 const stat=await lstat(resolved);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!owned(stat)||(stat.mode&0o077)!==0||
    stat.size<16||stat.size>MAX_MEDIA_BYTES)throw Error('invalid or oversized local media file');
 return resolved;
}
export async function assertPcmWav(path:string,workDir:string){
 const root=await realpath(workDir),resolved=await realpath(path);
 if(!resolved.startsWith(root+sep))throw Error('audio output escaped the private task directory');
 const stat=await lstat(resolved);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!owned(stat)||
    stat.size<44||stat.size>MAX_WAV_BYTES)throw Error('invalid or oversized converted audio');
 await chmod(resolved,0o600);
 const secureStat=await lstat(resolved);
 if((secureStat.mode&0o077)!==0)throw Error('converted audio permissions are unsafe');
 const fd=await open(resolved,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const invalid=()=>Error('FFmpeg did not produce a complete 16-bit mono 16 kHz PCM WAV');
  const header=Buffer.alloc(12);
  if((await fd.read(header,0,12,0)).bytesRead!==12||header.toString('ascii',0,4)!=='RIFF'||
     header.toString('ascii',8,12)!=='WAVE'||header.readUInt32LE(4)+8!==secureStat.size)throw invalid();
  // FFmpeg may write LIST/JUNK chunks before data. Walk bounded chunk headers
  // without loading the audio into memory, and reject incomplete/ambiguous WAVs.
  let offset=12,format=false,dataBytes=-1,chunks=0;
  while(offset<secureStat.size){
   if(++chunks>1024||offset+8>secureStat.size)throw invalid();
   const chunk=Buffer.alloc(8);
   if((await fd.read(chunk,0,8,offset)).bytesRead!==8)throw invalid();
   const kind=chunk.toString('ascii',0,4),size=chunk.readUInt32LE(4),start=offset+8;
   const next=start+size+(size%2);
   if(next>secureStat.size)throw invalid();
   if(kind==='fmt '){
    if(format||size<16)throw invalid();
    const fmt=Buffer.alloc(16);
    if((await fd.read(fmt,0,16,start)).bytesRead!==16||fmt.readUInt16LE(0)!==1||
       fmt.readUInt16LE(2)!==1||fmt.readUInt32LE(4)!==16000||
       fmt.readUInt32LE(8)!==PCM_BYTES_PER_SECOND||fmt.readUInt16LE(12)!==2||fmt.readUInt16LE(14)!==16)throw invalid();
    format=true;
   }else if(kind==='data'){
    if(!format||dataBytes!==-1||size===0||size%2!==0)throw invalid();
    dataBytes=size;
   }
   offset=next;
  }
  if(!format||dataBytes<0)throw invalid();
  if(dataBytes>MAX_DURATION_SECONDS*PCM_BYTES_PER_SECOND)throw Error(READING_DURATION_LIMIT_ERROR);
  return {path:resolved,durationMs:dataBytes*1000/PCM_BYTES_PER_SECOND};
 }finally{await fd.close();}
}
async function assertSrtOutput(path:string,workDir:string){
 const root=await realpath(workDir),resolved=await realpath(path);
 if(!resolved.startsWith(root+sep))throw Error('transcript output escaped the private task directory');
 const stat=await lstat(resolved);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!owned(stat)||stat.size<1||stat.size>MAX_SRT_BYTES)
  throw Error('invalid or oversized transcript output');
 await chmod(resolved,0o600);
 const secureStat=await lstat(resolved);
 if((secureStat.mode&0o077)!==0)throw Error('transcript permissions are unsafe');
 return await readFile(resolved,'utf8');
}
export async function transcribeLocalMedia(inputPath:string,fileName:string,workDir:string,
 onProgress?:(progress:TranscriptionProgress)=>void,signal?:AbortSignal):Promise<LocalTranscriptionResult>{
 if(!isSupportedMediaFileName(fileName))throw Error('支持 MP4、MOV、MKV、WebM、MP3、M4A、WAV、FLAC、OGG、OPUS 和 AAC 文件。');
 const root=await realpath(workDir),dirStat=await lstat(root);
 if(!dirStat.isDirectory()||dirStat.isSymbolicLink()||!owned(dirStat)||(dirStat.mode&0o077)!==0)throw Error('unsafe transcription work directory');
 const input=await assertPrivateInput(inputPath,root),config=await loadLocalTranscriberConfig();
 const audioPath=join(root,'audio.wav'),outputBase=join(root,'transcript'),srtPath=outputBase+'.srt';
 onProgress?.({phase:'extracting',percent:null});
 const extracted=await runBoundedProcess(config.ffmpegPath,buildFfmpegArgs(input,audioPath),{
  cwd:root,timeoutMs:20*60*1000,maxStderrBytes:64*1024,signal
 });
 if(extracted.code!==0)throw Error('音轨提取失败，请确认媒体文件包含可读取的音轨。');
 const audio=await assertPcmWav(audioPath,root);
 const versionResult=await runBoundedProcess(config.whisperPath,['--version'],{
  cwd:root,timeoutMs:10_000,maxStdoutBytes:4096,maxStderrBytes:4096,captureStdout:true,signal
 });
 if(versionResult.code!==0)throw Error('无法读取 whisper.cpp 版本。');
 const engineVersion=parseWhisperVersion(versionResult.stdout+'\n'+versionResult.stderr);
 onProgress?.({phase:'transcribing',percent:0});
 let last=0;
 const result=await runBoundedProcess(config.whisperPath,buildWhisperArgs(config.modelPath,audio.path,outputBase),{
  cwd:root,timeoutMs:6*60*60*1000,maxStderrBytes:64*1024,signal,
  onProgress:percent=>{if(percent>=last){last=percent;onProgress?.({phase:'transcribing',percent});}}
 });
 if(result.code!==0)throw Error('whisper.cpp 转写失败，请检查模型文件和本机资源。');
 const srt=await assertSrtOutput(srtPath,root);
 const parsed=parseSubtitleFile('transcript.srt',srt);
 const audioEndMs=Math.floor(audio.durationMs);
 let normalized=false;
 const segments=parsed.segments.map(segment=>{
  if(segment.endMs<=audioEndMs)return segment;
  if(segment.startMs>=audioEndMs||segment.endMs-audio.durationMs>WHISPER_EOF_TOLERANCE_MS)throw Error(WHISPER_TIMESTAMP_ERROR);
  normalized=true;
  return {...segment,endMs:audioEndMs};
 });
 return {segments,original:normalized?formatTranscriptSegments(segments):parsed.original,engine:'whisper.cpp',engineVersion,model:config.modelName};
}
