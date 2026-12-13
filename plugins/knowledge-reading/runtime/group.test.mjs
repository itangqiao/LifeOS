import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,realpath,rm,writeFile,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {packReadingRelease} from './release.mjs';
import {stageReadingRuntime,openReadingRuntime,runInstalledReading,assertReadingRuntimeIdle,
  recoverReadingRuntime,ReadingExitUnconfirmed} from '../../../src/supervisor/builtin-pipe.mjs';

test('installation identity, streaming, cancellation and bounded recovery', {skip:process.platform==='win32'}, async t=>{
  const dir=await realpath(await mkdtemp(join(tmpdir(),'reading-process-')));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const dist=join(dir,'dist'),root=join(dir,'host'),cwd=join(dir,'job');
  const id=randomUUID(),revision=id+':'+randomUUID();
  await packReadingRelease(dist);
  await stageReadingRuntime(root,id,dist);
  const snapshot=await openReadingRuntime(root,revision);
  await assert.rejects(openReadingRuntime(root,randomUUID()+':'+randomUUID()),/installation changed/);
  await assert.rejects(runInstalledReading({...snapshot},cwd,'input.wav'),/host-issued/);
  await mkdir(cwd,{mode:0o700});
  await writeFile(join(cwd,'input.wav'),Buffer.alloc(64),{mode:0o600});
  const env={...process.env};
  t.after(()=>{process.env=env;});
  delete process.env.LIFEOS_FFMPEG_BIN;
  await assert.rejects(runInstalledReading(snapshot,cwd,'input.wav',()=>{}),{code:'config'});
  await assertReadingRuntimeIdle(root);
  const fake=join(dir,'ffmpeg'),model=join(dir,'model.bin');
  await writeFile(model,Buffer.alloc(8*1024*1024),{mode:0o600});
  await writeFile(fake,'#!/bin/sh\nexec /bin/sleep 8\n',{mode:0o700});
  Object.assign(process.env,{LIFEOS_FFMPEG_BIN:fake,LIFEOS_WHISPER_CLI:fake,LIFEOS_WHISPER_MODEL:model});
  const control=new AbortController(),events=[];
  const cancelled=runInstalledReading(snapshot,cwd,'input.wav',p=>{
    events.push(p);setTimeout(()=>control.abort(),150);
  },control.signal);
  await assert.rejects(cancelled,{code:'cancelled'});
  assert.deepEqual(events,[{phase:'extracting',percent:null}]);
  await assertReadingRuntimeIdle(root);

  // A fixed test-only native tool remains in the worker group after its
  // Node leader exits. Never target a process outside this isolated fixture.
  let started;
  const ready=new Promise(resolve=>{started=resolve;});
  const job=runInstalledReading(snapshot,cwd,'input.wav',started);
  await Promise.race([ready,job]);
  await delay(300);
  const lock=join(root,'active.json');
  const {pid,pgid}=JSON.parse(await readFile(lock,'utf8'));
  assert.ok(pid>1&&pid===pgid&&pid!==process.pid);
  process.kill(pid,'SIGKILL');
  await assert.rejects(job,ReadingExitUnconfirmed);
  assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
  process.kill(-pgid,0);
  await assert.rejects(assertReadingRuntimeIdle(root),ReadingExitUnconfirmed);
  await assert.rejects(recoverReadingRuntime(snapshot),ReadingExitUnconfirmed);
  await assert.rejects(runInstalledReading(snapshot,cwd,'input.wav',()=>{}),ReadingExitUnconfirmed);
  let gone=false;
  for(let i=0;i<200;i++){
    try {process.kill(-pgid,0);}
    catch(error) {if(error.code!=='ESRCH')throw error;gone=true;break;}
    await delay(100);
  }
  assert.ok(gone,'owned tool group must disappear before recovery');
  const wrong=await openReadingRuntime(root,id+':'+randomUUID());
  await assert.rejects(recoverReadingRuntime(wrong),ReadingExitUnconfirmed);
  assert.equal(await recoverReadingRuntime(snapshot),'recovered');
  assert.equal(await recoverReadingRuntime(snapshot),'idle');
});
