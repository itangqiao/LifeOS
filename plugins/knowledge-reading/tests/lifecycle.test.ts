import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {archive} from '../archive.ts';
import {setTimeout as delay} from 'node:timers/promises';
import {CatalogRemovalCoordinator} from '../../../src/supervisor/catalog-removal-coordinator.ts';
import {packDirectory} from '../../../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {
 ReadingTaskBusy,reserveReadingTranscription,writeBoundedReadingUpload,queueReadingTranscription,
 getReadingTranscription,recoverReadingTranscription,launchReadingTranscription,cancelReadingTranscription
} from '../server/transcription.ts';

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
test('disable, keep and purge refuse live transcription; cancellation permits keep/reinstall',async t=>{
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
const fs=require('node:fs');if(process.argv.includes('--version')){console.log('whisper.cpp version: 1.9.2');process.exit();}process.on('SIGTERM',()=>{fs.writeFileSync('stopped','1');process.exit();});fs.writeFileSync('started',String(process.pid));setTimeout(()=>process.exit(9),5000);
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
 let pid=0;
 try{
  await waitMarker('started');
  pid=Number(await readFile(join(reserved.workDir,'started'),'utf8'));
  // Let the fake worker's last progress receipt settle before lifecycle calls.
  await delay(100);
  const blocked=/请先取消知识精读转写，或确认进程停止后恢复任务/;
  await assert.rejects(store.setEnabled('knowledge.reading',false,(await store.status()).token),blocked);
  const plan=await store.plan('knowledge.reading');
  await assert.rejects(store.uninstall('knowledge.reading',{token:plan.token,data:'keep'}),blocked);
  await assert.rejects(store.uninstall('knowledge.reading',{token:plan.token,data:'purge',confirmPurge:'knowledge.reading'}),blocked);
  process.kill(pid,0); // Guard must not signal an unverified process.
  assert.equal((await store.status()).statuses[0].effective,true);
  assert.deepEqual(await readFile(reserved.inputPath),wav);
  assert.equal(await cancelReadingTranscription(queued.id),true);
 }finally{
  await cancelReadingTranscription(queued.id);
  await job;
 }
 assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
 assert.equal((await getReadingTranscription(store,queued.id)).state,'cancelled');
 await assert.rejects(stat(reserved.workDir),{code:'ENOENT'});
 const original='[00:00 - 00:01] 保留的试验逐字稿';
 const {rows}=await store.withReadingNotes((dir,revision)=>archive(dir,revision));
 assert.equal(rows.length,0);
 // Seed a compatible existing note in the isolated archive to exercise retention.
 const dir=await store.withReadingNotes(async dir=>dir);
 const entry={key:'BV1234567890:1',sourceUrl,title:'保留资料',providerNoteId:'fixture',original,summary:'保留摘要',savedAt:'2026-12-13T00:00:00.000Z'};
 await writeFile(join(dir,'notes-v1.json'),JSON.stringify([entry]),{mode:0o600,flag:'wx'});
 await store.setEnabled('knowledge.reading',false,(await store.status()).token);
 await store.uninstall('knowledge.reading',{token:(await store.plan('knowledge.reading')).token,data:'keep'});
 const pkg=Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package')));
 await store.install(pkg);await store.setEnabled('knowledge.reading',true,(await store.status()).token);
 assert.deepEqual((await store.withReadingNotes((dir,revision)=>archive(dir,revision))).rows,[{...entry,sourceKind:'biji'}]);
 assert.equal((await getReadingTranscription(store,queued.id)).state,'cancelled');
});

test('coordinated removal refuses preexisting durable lock before journaling',async t=>{
 const base=await mkdtemp(join(tmpdir(),'reading-coordinated-'));t.after(()=>rm(base,{recursive:true,force:true}));
 const roots={static:join(base,'static'),managed:join(base,'managed'),runtime:join(base,'runtime'),approval:join(base,'approval')};
 const store=new FilesystemSupervisor(roots.static,roots.managed,roots.runtime,500);
 const pkg=Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package')));
 await store.install(pkg);await store.setEnabled('knowledge.reading',true,(await store.status()).token);
 const dir=await store.withReadingNotes(async dir=>dir);
 await store.setEnabled('knowledge.reading',false,(await store.status()).token);
 const lock=join(dir,'transcriptions','active.lock');await mkdir(lock,{recursive:true,mode:0o700});
 const coordinator=new CatalogRemovalCoordinator(roots),plan=await coordinator.preview('knowledge.reading');
 await assert.rejects(coordinator.start('knowledge.reading',plan.token,'knowledge.reading'),/请先取消知识精读转写，或确认进程停止后恢复任务/);
 assert.equal((await coordinator.status()).state,'idle');
 await stat(lock);
 assert.equal((await store.status()).statuses.length,1);
});
