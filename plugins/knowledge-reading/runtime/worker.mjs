// Offline one-shot entrypoint. It is not a service and does not receive code.
import {lstat,realpath} from 'node:fs/promises';
import {basename,isAbsolute,join} from 'node:path';
import {WHISPER_TIMESTAMP_ERROR,READING_DURATION_LIMIT_ERROR,isSupportedMediaFileName,transcribeLocalMedia} from './server/transcriber.ts';

const protocol='lifeos.knowledge.reading.transcribe.v1';
const write=value=>process.stdout.write(JSON.stringify(value)+'\n');
const [action,leaf,...extra]=process.argv.slice(2);

if(action==='--probe'&&leaf===undefined){
 write({id:'knowledge.reading',protocol,pid:process.pid});
}else{
 const abort=new AbortController();
 const stop=()=>abort.abort();
 process.once('SIGINT',stop);
 process.once('SIGTERM',stop);
 try{
  if(action!=='--transcribe'||extra.length||typeof leaf!=='string'||
     leaf!==basename(leaf)||!/^input\.[a-z0-9]+$/.test(leaf)||!isSupportedMediaFileName(leaf))
   throw Error('invalid task entry');
  const cwd=process.cwd(),root=await realpath(cwd),s=await lstat(root);
  if(!isAbsolute(root)||cwd!==root||!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o077)!==0)
   throw Error('invalid private work directory');
  let last='';
  const result=await transcribeLocalMedia(join(root,leaf),leaf,root,p=>{
   if(abort.signal.aborted)return;
   const next=p.phase+':'+String(p.percent);
   if(next!==last){last=next;write({kind:'progress',...p});}
  },abort.signal);
  if(abort.signal.aborted)throw Error('aborted');
  const encoded=JSON.stringify({kind:'succeeded',result});
  if(Buffer.byteLength(encoded)>16*1024*1024)throw Error('result exceeds prototype transport limit');
  process.stdout.write(encoded+'\n');
 }catch(error){
  const message=error instanceof Error?error.message:'';
  const code=message===WHISPER_TIMESTAMP_ERROR?'timestamp':
   message===READING_DURATION_LIMIT_ERROR?'duration':
   message.includes('尚未配置')?'config':message.includes('timed out')?'timeout':
   /FFmpeg|音轨/.test(message)?'audio':message.includes('模型')?'model':
   /transcription directory|permission/.test(message)?'directory':'failed';
  write(abort.signal.aborted?{kind:'cancelled'}:{kind:'failed',code});
  process.exitCode=abort.signal.aborted?130:1;
 }finally{
  process.off('SIGINT',stop);
  process.off('SIGTERM',stop);
 }
}
