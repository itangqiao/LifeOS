import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat,writeFile,mkdir,readdir,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {archive,ArchiveCapacityExceeded} from '../archive.ts';
import {setTimeout as delay} from 'node:timers/promises';
import {withCatalogWriteLock} from '../../../src/supervisor/catalog-write-lock.ts';
import {installReadingForTest} from './install-builtin.ts';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {
 ReadingTaskBusy,reserveReadingTranscription,writeBoundedReadingUpload,queueReadingTranscription,
 getReadingTranscription,listReadingTranscriptions,recoverReadingTranscription,failReadingTranscriptionUpload,
 launchReadingTranscription,cancelReadingTranscription,retryReadingSave
} from '../server/transcription.ts';

const sourceUrl='https://www.bilibili.com/video/BV1234567890';
async function setup(t:import('node:test').TestContext){
 const root=await mkdtemp(join(tmpdir(),'reading-transcription-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const store=new FilesystemSupervisor(root,undefined,undefined,500);
 await installReadingForTest(store);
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
 try{
  await waitMarker('started');
  // The engine's started marker may precede completion of the preceding
  // progress receipt write. Acquire the test-owned lock with bounded waiting;
  // do not retry any assertion or callback that has already acquired it.
  for(let attempt=0;;attempt++){
   let entered=false;
   try{
    await withCatalogWriteLock(root,async()=>{
     entered=true;
     assert.equal(await cancelReadingTranscription(queued.id),true);
     await waitMarker('stopped');
     await delay(90);
    });
    break;
   }catch(error){
    if(entered||attempt>=25||!(error instanceof Error)||
       error.message!=='store locked; catalog write coordination active or stale; inspect before recovery')throw error;
    await delay(20);
   }
  }
 }finally{
  // Never let test teardown remove the isolated store while a job is running.
  await cancelReadingTranscription(queued.id);
  await job;
 }
 assert.equal((await getReadingTranscription(store,queued.id)).state,'cancelled');
 await assert.rejects(stat(reserved.workDir),{code:'ENOENT'});
 const next=await reserveReadingTranscription(store,metadata);
 await failReadingTranscriptionUpload(store,next.task.id,next.workDir);
});

test('receipt capacity rotates oldest safe terminal receipts without deleting history or residual work',async t=>{
 const {store}=await setup(t),metadata={sourceUrl,title:'收据容量',fileName:'sample.wav'};
 const first=await reserveReadingTranscription(store,metadata);
 await failReadingTranscriptionUpload(store,first.task.id,first.workDir);
 const dir=await store.withReadingNotes(async dir=>dir),root=join(dir,'transcriptions'),tasks=join(root,'tasks');
 const original=JSON.parse(await readFile(join(tasks,first.task.id+'.json'),'utf8'));
 const ids:string[]=[],bytes:Buffer[]=[];
 for(let i=0;i<99;i++){
  const id=randomUUID(),date=new Date(Date.UTC(2020,0,1,0,i)).toISOString();
  const data=Buffer.from(JSON.stringify({...original,id,createdAt:date,updatedAt:date}));
  ids.push(id);bytes.push(data);await writeFile(join(tasks,id+'.json'),data,{mode:0o600,flag:'wx'});
 }
 // The oldest receipt still owns residual work and must not be moved.
 await mkdir(join(root,'work',ids[0]),{mode:0o700});
 await writeFile(join(root,'work',ids[0],'retained.txt'),'keep',{mode:0o600});
 assert.equal((await readdir(tasks)).filter(x=>x.endsWith('.json')).length,100);
 const next=await reserveReadingTranscription(store,metadata);
 assert.equal((await readdir(tasks)).filter(x=>x.endsWith('.json')).length,100);
 assert.deepEqual(await readFile(join(root,'history',ids[1]+'.json')),bytes[1]);
 assert.deepEqual(await readFile(join(tasks,ids[0]+'.json')),bytes[0]);
 assert.equal(await readFile(join(root,'work',ids[0],'retained.txt'),'utf8'),'keep');
 assert.equal((await getReadingTranscription(store,ids[1])).id,ids[1]);
 await failReadingTranscriptionUpload(store,next.task.id,next.workDir);
});

test('full archive retains verified result, restart recovery and save-only retry preserve history',async t=>{
 const {store,root}=await setup(t);
 const ffmpeg=join(root,'ffmpeg-save.cjs'),whisper=join(root,'whisper-save.cjs'),model=join(root,'model.bin'),calls=join(root,'engine-calls');
 // 20 ms of valid PCM, so the synthetic 1 ms cue fits within the source.
 const sampleBytes=640,wav=Buffer.alloc(44+sampleBytes);
 wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
 wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);
 wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(sampleBytes,40);
 await writeFile(ffmpeg,'#!'+process.execPath+'\nrequire("node:fs").writeFileSync(process.argv.at(-1),Buffer.from('+JSON.stringify(wav.toString('base64'))+',"base64"));\n',{mode:0o700});
 const transcript='1\n00:00:00,000 --> 00:00:00,001\n已验证中文逐字稿\n\n';
 await writeFile(whisper,'#!'+process.execPath+'\nconst fs=require("node:fs");if(process.argv.includes("--version")){console.log("whisper.cpp version: 1.9.2");process.exit();}fs.appendFileSync('+JSON.stringify(calls)+',"1");fs.writeFileSync(process.argv[process.argv.indexOf("-of")+1]+".srt",'+JSON.stringify(transcript)+');\n',{mode:0o700});
 await writeFile(model,Buffer.alloc(8*1024*1024),{mode:0o600});
 for(const [key,value] of Object.entries({LIFEOS_FFMPEG_BIN:ffmpeg,LIFEOS_WHISPER_CLI:whisper,LIFEOS_WHISPER_MODEL:model})){
  const saved=process.env[key];process.env[key]=value;
  t.after(()=>{if(saved===undefined)delete process.env[key];else process.env[key]=saved;});
 }
 const dir=await store.withReadingNotes(async dir=>dir),archiveFile=join(dir,'notes-v1.json');
 const legacy=(part:number,original:string,summary:string)=>({sourceKind:'biji',key:'BV1234567890:'+part,sourceUrl:sourceUrl+'?p='+part,title:'历史资料 '+part,
  providerNoteId:'legacy-'+part,original,summary,savedAt:'2026-01-01T00:00:00.000Z'});
 const rows=[2,3,4,5].map(part=>legacy(part,'甲'.repeat(1_500_000),'乙'.repeat(500_000)));
 const tail=legacy(6,'x','摘要');rows.push(tail);
 const target=24*1024*1024-64;
 tail.original+='x'.repeat(target-Buffer.byteLength(JSON.stringify(rows)));
 const full=Buffer.from(JSON.stringify(rows));assert.equal(full.length,target);
 await writeFile(archiveFile,full,{mode:0o600});
 const metadata={sourceUrl,title:'容量边界',fileName:'sample.wav'};
 const {revision}=await store.withReadingNotes((dir,rev)=>archive(dir,rev));
 await assert.rejects(store.withReadingNotes((d,rev)=>archive(d,rev,{sourceKind:'subtitle-file',sourceUrl,title:'超容量',fileName:'sample.srt',segments:[{startMs:0,endMs:1,text:'测试'}],confirmed:true,revision})),ArchiveCapacityExceeded);
 assert.deepEqual(await readFile(archiveFile),full);
 const reserved=await reserveReadingTranscription(store,metadata);
 await writeBoundedReadingUpload(uploadRequest(wav),reserved.inputPath);
 const queued=await queueReadingTranscription(store,reserved.task.id,reserved.task.revision);
 await launchReadingTranscription(store,queued,reserved.workDir);
 const pendingPath=join(reserved.workDir,'pending-save.json'),receipt=join(dir,'transcriptions','tasks',queued.id+'.json');
 const reopened=new FilesystemSupervisor(root,undefined,undefined,500);
 const pending=await getReadingTranscription(reopened,queued.id);
 assert.equal(pending.state,'pending-save');assert.match(pending.error??'',/24 MiB/);
 assert.equal(await readFile(calls,'utf8'),'1');
 assert.equal((await stat(pendingPath)).mode&0o777,0o600);
 const checkpoint=await readFile(pendingPath);
 assert.deepEqual(await readFile(archiveFile),full);
 await assert.rejects(stat(reserved.inputPath),{code:'ENOENT'});
 await assert.rejects(reserveReadingTranscription(reopened,{...metadata,sourceUrl:sourceUrl+'?p=7'}),ReadingTaskBusy);
 assert.equal((await retryReadingSave(reopened,queued.id)).state,'pending-save');
 assert.deepEqual(await readFile(pendingPath),checkpoint);
 // Model a process crash between the durable result and receipt transition.
 await writeFile(receipt,JSON.stringify({...pending,state:'running',phase:'transcribing'}),{mode:0o600});
 assert.equal((await getReadingTranscription(reopened,queued.id)).state,'unconfirmed');
 assert.equal((await recoverReadingTranscription(reopened,queued.id,true)).state,'pending-save');
 assert.deepEqual(await readFile(pendingPath),checkpoint);
 // Corruption must fail closed; no engine call, archive write or cleanup.
 const damaged=JSON.parse(checkpoint.toString('utf8'));damaged.sha256='0'.repeat(64);
 await writeFile(pendingPath,JSON.stringify(damaged),{mode:0o600});
 await assert.rejects(retryReadingSave(reopened,queued.id),/invalid pending transcription/);
 assert.deepEqual(await readFile(archiveFile),full);
 await writeFile(pendingPath,checkpoint,{mode:0o600});
 // Fixture-only release of capacity; preserve one original legacy row.
 const kept=[rows[0]];await writeFile(archiveFile,JSON.stringify(kept),{mode:0o600});
 // Remove executable to prove the retry cannot use the engine again.
 await rm(whisper);
 const saved=await retryReadingSave(reopened,queued.id);
 assert.equal(saved.state,'completed');
 const shelf=await reopened.withReadingNotes((dir,rev)=>archive(dir,rev));
 assert.equal(shelf.rows.length,2);assert.deepEqual(shelf.rows[1],kept[0]);
 assert.match(shelf.rows[0].original,/已验证中文逐字稿/);
 assert.equal(await readFile(calls,'utf8'),'1');
 assert.equal((await retryReadingSave(reopened,queued.id)).state,'completed');
 await assert.rejects(stat(reserved.workDir),{code:'ENOENT'});
 await assert.rejects(stat(join(dir,'transcriptions','active.lock')),{code:'ENOENT'});
});

test('restart reconciles an exact committed checkpoint and preserves conflicting content',async t=>{
 const {store,root}=await setup(t);
 const reserved=await reserveReadingTranscription(store,{sourceUrl,title:'重启对账',fileName:'sample.wav'});
 const task=await queueReadingTranscription(store,reserved.task.id,reserved.task.revision);
 const dir=await store.withReadingNotes(async dir=>dir),receipt=join(dir,'transcriptions','tasks',task.id+'.json');
 const note={sourceKind:'whisper',key:task.key,sourceUrl:task.sourceUrl,title:task.title,original:'[00:00:00.000 - 00:00:00.001] 已识别\n',
  segments:[{startMs:0,endMs:1,text:'已识别'}],fileName:task.fileName,transcription:{engine:'whisper.cpp',engineVersion:'1.9.2',model:'model.bin'}};
 const {createHash}=await import('node:crypto');
 const pendingPath=join(reserved.workDir,'pending-save.json');
 await writeFile(pendingPath,JSON.stringify({schema:1,id:task.id,revision:task.revision,note,sha256:createHash('sha256').update(JSON.stringify(note)).digest('hex')}),{mode:0o600});
 await writeFile(receipt,JSON.stringify({...task,state:'pending-save',phase:'saving',progress:100}),{mode:0o600});
 const reopened=new FilesystemSupervisor(root,undefined,undefined,500);
 // Simulate a restored archive missing only its lock, in this private fixture.
 const lock=join(dir,'transcriptions','active.lock'),backup=join(root,'fixture-lock');
 const before=await readFile(pendingPath),priorReceipt=await readFile(receipt);
 const activation=await reopened.status(),plan=await reopened.plan('knowledge.reading');
 await rename(lock,backup);
 const blocked=/待保存.*人工检查/;
 await assert.rejects(reopened.uninstall('knowledge.reading',{token:plan.token,data:'purge',confirmPurge:'knowledge.reading'}),blocked);
 await assert.rejects(reopened.uninstall('knowledge.reading',{token:plan.token,data:'keep'}),blocked);
 await assert.rejects(reopened.setEnabled('knowledge.reading',false,activation.token),blocked);
 assert.deepEqual(await reopened.status(),activation);
 assert.deepEqual(await readFile(pendingPath),before);
 assert.deepEqual(await readFile(receipt),priorReceipt);
 await assert.rejects(stat(lock),{code:'ENOENT'});
 await rename(backup,lock);
 // A same-key but different archive row must not satisfy reconciliation.
 await reopened.withReadingNotes((d,rev)=>archive(d,rev,{...note,segments:[{startMs:0,endMs:1,text:'不同内容'}],confirmed:true,revision:rev}));
 assert.equal((await getReadingTranscription(reopened,task.id)).state,'pending-save');
 assert.equal((await retryReadingSave(reopened,task.id)).state,'pending-save');
 assert.equal((await stat(pendingPath)).isFile(),true);
 // Test fixture only: simulate the exact archive commit before receipt update.
 await rm(join(dir,'notes-v1.json'));
 await reopened.withReadingNotes((d,rev)=>archive(d,rev,{...note,confirmed:true,revision:rev}));
 assert.equal((await getReadingTranscription(reopened,task.id)).state,'completed');
 assert.equal((await reopened.withReadingNotes((dir,rev)=>archive(dir,rev))).rows.length,1);
 await assert.rejects(stat(reserved.workDir),{code:'ENOENT'});
 await assert.rejects(stat(join(dir,'transcriptions','active.lock')),{code:'ENOENT'});
 // Completed receipts and harmless residual work must not block deactivation.
 await mkdir(reserved.workDir,{mode:0o700});
 await writeFile(join(reserved.workDir,'old.log'),'fixture',{mode:0o600});
 await reopened.setEnabled('knowledge.reading',false,(await reopened.status()).token);
 assert.equal((await reopened.status()).statuses[0].effective,false);
});
