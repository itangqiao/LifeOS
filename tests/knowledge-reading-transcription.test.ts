import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {withCatalogWriteLock} from '../src/supervisor/catalog-write-lock.ts';
import {packDirectory} from '../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {
 ReadingTaskBusy,reserveReadingTranscription,writeBoundedReadingUpload,queueReadingTranscription,
 getReadingTranscription,listReadingTranscriptions,recoverReadingTranscription,failReadingTranscriptionUpload,
 launchReadingTranscription,cancelReadingTranscription
} from '../src/supervisor/knowledge-reading-transcription.ts';

const sourceUrl='https://www.bilibili.com/video/BV1234567890';
async function setup(t:import('node:test').TestContext){
 const root=await mkdtemp(join(tmpdir(),'reading-transcription-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const store=new FilesystemSupervisor(root,undefined,undefined,500);
 const pkg=Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package')));
 await store.install(pkg);await store.setEnabled('knowledge.reading',true,(await store.status()).token);
 return {store,root};
}
function uploadRequest(bytes:Buffer,declared=bytes.length){
 return new Request('http://localhost/upload',{method:'POST',headers:{'content-type':'application/octet-stream','content-length':String(declared)},body:new Uint8Array(bytes)});
}
test('local transcription upload is bounded, serialized and recoverable after interruption',async t=>{
 const {store}=await setup(t),metadata={sourceUrl,title:'本机转写',fileName:'sample.wav'};
 const reservation=await reserveReadingTranscription(store,metadata);
 const bytes=Buffer.from('RIFF-test-local-audio-payload');
 assert.equal(await writeBoundedReadingUpload(uploadRequest(bytes),reservation.inputPath),bytes.length);
 assert.deepEqual(await readFile(reservation.inputPath),bytes);
 const queued=await queueReadingTranscription(store,reservation.task.id,reservation.task.revision);
 assert.equal(queued.state,'queued');
 await assert.rejects(reserveReadingTranscription(store,metadata),ReadingTaskBusy);
 assert.equal((await getReadingTranscription(store,queued.id)).state,'unconfirmed');
 assert.equal((await listReadingTranscriptions(store))?.state,'unconfirmed');
 await assert.rejects(recoverReadingTranscription(store,queued.id,false),/必须确认/);
 const recovered=await recoverReadingTranscription(store,queued.id,true);
 assert.equal(recovered.state,'interrupted');
 assert.equal((await getReadingTranscription(store,queued.id)).state,'interrupted');
 const next=await reserveReadingTranscription(store,metadata);
 await failReadingTranscriptionUpload(store,next.task.id,next.workDir);
 assert.equal((await getReadingTranscription(store,next.task.id)).state,'failed');
});
test('invalid media length removes partial upload and leaves an explicit failed receipt',async t=>{
 const {store}=await setup(t),reservation=await reserveReadingTranscription(store,{sourceUrl,title:'失败上传',fileName:'sample.wav'});
 const bytes=Buffer.from('short-media');
 await assert.rejects(writeBoundedReadingUpload(uploadRequest(bytes,bytes.length+1),reservation.inputPath),/长度校验失败/);
 await failReadingTranscriptionUpload(store,reservation.task.id,reservation.workDir);
 assert.equal((await getReadingTranscription(store,reservation.task.id)).state,'failed');
 await assert.rejects(stat(reservation.inputPath));
});

test('acknowledged cancellation settles and frees the task after short catalog lock contention',async t=>{
 const {store,root}=await setup(t);
 const ffmpeg=join(root,'ffmpeg.cjs'),whisper=join(root,'whisper.cjs'),model=join(root,'model.bin');
 const wav=Buffer.alloc(46);
 wav.write('RIFF',0);wav.writeUInt32LE(38,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);
 wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(2,40);
 await writeFile(ffmpeg,`#!${process.execPath}
require('node:fs').writeFileSync(process.argv.at(-1),Buffer.from('${wav.toString('base64')}','base64'));
`,{mode:0o700});
 await writeFile(whisper,`#!${process.execPath}
const fs=require('node:fs');if(process.argv.includes('--version')){console.log('whisper.cpp version: 1.9.2');process.exit();}process.on('SIGTERM',()=>{fs.writeFileSync('stopped','1');process.exit();});fs.writeFileSync('started','1');setTimeout(()=>process.exit(9),5000);
`,{mode:0o700});
 await writeFile(model,Buffer.alloc(8*1024*1024),{mode:0o600});
 for(const [key,value] of Object.entries({LIFEOS_FFMPEG_BIN:ffmpeg,LIFEOS_WHISPER_CLI:whisper,LIFEOS_WHISPER_MODEL:model})){
  const saved=process.env[key]; process.env[key]=value;
  t.after(()=>{if(saved===undefined)delete process.env[key];else process.env[key]=saved;});
 }
 const metadata={sourceUrl,title:'取消竞争',fileName:'sample.wav'};
 const reserved=await reserveReadingTranscription(store,metadata);
 await writeBoundedReadingUpload(uploadRequest(wav),reserved.inputPath);
 const queued=await queueReadingTranscription(store,reserved.task.id,reserved.task.revision);
 const job=launchReadingTranscription(store,queued,reserved.workDir);
 const waitMarker=async(name:string)=>{
  for(let attempt=0;attempt<100;attempt++){
   if(await stat(join(reserved.workDir,name)).then(()=>true,()=>false))return;
   await delay(20);
  }
  assert.fail('no process marker: '+name);
 };
 await waitMarker('started');
 await withCatalogWriteLock(root,async()=>{
  assert.equal(await cancelReadingTranscription(queued.id),true);
  await waitMarker('stopped');
  await delay(90);
 });
 await job;
 assert.equal((await getReadingTranscription(store,queued.id)).state,'cancelled');
 await assert.rejects(stat(reserved.workDir),{code:'ENOENT'});
 const next=await reserveReadingTranscription(store,metadata);
 await failReadingTranscriptionUpload(store,next.task.id,next.workDir);
});
