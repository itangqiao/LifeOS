import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packDirectory} from '../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {
 ReadingTaskBusy,reserveReadingTranscription,writeBoundedReadingUpload,queueReadingTranscription,
 getReadingTranscription,listReadingTranscriptions,recoverReadingTranscription,failReadingTranscriptionUpload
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
