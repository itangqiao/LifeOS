import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
 buildFfmpegArgs,buildWhisperArgs,isSupportedMediaFileName,parseWhisperProgress,parseWhisperVersion,runBoundedProcess,assertPcmWav,READING_DURATION_LIMIT_ERROR
} from '../src/supervisor/knowledge-reading-transcriber.ts';

test('whisper CLI plan converts local media without network protocols or caller flags',()=>{
 const args=buildFfmpegArgs('/private/task/input.mp4','/private/task/audio.wav');
 assert.ok(args.includes('-protocol_whitelist'));
 assert.equal(args[args.indexOf('-protocol_whitelist')+1],'file');
 assert.ok(args.includes('0:a:0'));
 assert.ok(args.includes('16000'));
 assert.ok(args.includes('pcm_s16le'));
 assert.ok(args.includes('-xerror'));
 assert.equal(args[args.indexOf('-t')+1],'10801');
 assert.equal(args[args.indexOf('-af')+1],'aresample=16000,asetpts=N/SR/TB');
 assert.ok(!args.some(x=>/^https?:/i.test(x)));
 const whisper=buildWhisperArgs('/models/ggml-small.bin','/private/task/audio.wav','/private/task/transcript');
 assert.deepEqual(whisper,['-m','/models/ggml-small.bin','-f','/private/task/audio.wav','-l','auto','-t','4','-osrt','-of','/private/task/transcript','-pp']);
});
test('media allowlist rejects playlists, paths and unsafe names',()=>{
 for(const name of ['lecture.mp4','audio.wav','notes.flac','talk.webm','voice.opus'])assert.equal(isSupportedMediaFileName(name),true);
 for(const name of ['../secret.wav','/tmp/file.wav','live.m3u8','stream.pls','x.exe','empty','bad\\path.mp4'])assert.equal(isSupportedMediaFileName(name),false);
});
test('parses stable whisper progress and version output',()=>{
 assert.equal(parseWhisperProgress('whisper_print_progress_callback: progress =  45%'),45);
 assert.equal(parseWhisperProgress('progress = 120%'),100);
 assert.equal(parseWhisperProgress('loading model'),null);
 assert.equal(parseWhisperVersion('whisper.cpp version: 1.9.6\n'),'1.9.6');
 assert.throws(()=>parseWhisperVersion('unknown version'));
});
test('runs trusted local process with bounded stdout/stderr and progress callback',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'lifeos-whisper-test-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 const progress:number[]=[];
 const result=await runBoundedProcess(process.execPath,['-e','process.stdout.write("ok");process.stderr.write("progress = 25%\\nprogress = 75%\\n");'],{
  cwd,timeoutMs:5000,captureStdout:true,maxStdoutBytes:16,maxStderrBytes:128,onProgress:n=>progress.push(n)
 });
 assert.equal(result.code,0);assert.equal(result.stdout,'ok');assert.deepEqual(progress,[25,75]);
});
test('terminates a local process when its bounded diagnostic output is exceeded',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'lifeos-whisper-limit-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 await assert.rejects(runBoundedProcess(process.execPath,['-e','process.stderr.write("x".repeat(2048));setTimeout(()=>{},5000);'],{
  cwd,timeoutMs:5000,maxStderrBytes:64
 }),/diagnostic limit/);
});
test('supports cooperative cancellation and process timeouts',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'lifeos-whisper-cancel-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 const controller=new AbortController();
 const running=runBoundedProcess(process.execPath,['-e','setTimeout(()=>{},5000);'],{cwd,timeoutMs:10000,signal:controller.signal});
 setTimeout(()=>controller.abort(),50);
 await assert.rejects(running,/cancelled/);
 await assert.rejects(runBoundedProcess(process.execPath,['-e','setTimeout(()=>{},5000);'],{cwd,timeoutMs:100}),/timed out/);
});

test('PCM duration boundary rejects overflow, accepts exact limit and checks RIFF chunks',async t=>{
 const cwd=await mkdtemp(join(tmpdir(),'lifeos-whisper-duration-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 // Sparse synthetic WAV: realistic FFmpeg LIST chunk, no hundreds of MB in memory.
 const path=join(cwd,'audio.wav');
 async function writeWav(bytes:number,declared=bytes){
  const h=Buffer.alloc(56);
  h.write('RIFF',0);h.writeUInt32LE(48+declared,4);h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);
  h.writeUInt32LE(16000,24);h.writeUInt32LE(32000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);
  h.write('JUNK',36);h.writeUInt32LE(4,40);h.write('data',48);h.writeUInt32LE(declared,52);
  const fd=await open(path,'w',0o600);
  try{await fd.writeFile(h);await fd.truncate(h.length+bytes);}finally{await fd.close();}
 }
 for(const seconds of [10799,10800]){
  await writeWav(seconds*32000);assert.equal(await assertPcmWav(path,cwd),path);
 }
 for(const bytes of [10800*32000+2,10801*32000]){
  await writeWav(bytes);await assert.rejects(assertPcmWav(path,cwd),error=>error instanceof Error&&error.message===READING_DURATION_LIMIT_ERROR);
 }
 await writeWav(32000,64000);await assert.rejects(assertPcmWav(path,cwd),/complete/);
 await writeWav(0);await assert.rejects(assertPcmWav(path,cwd),/complete/);
});
