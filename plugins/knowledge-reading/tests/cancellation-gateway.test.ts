import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {withCatalogWriteLock} from '../../../src/supervisor/catalog-write-lock.ts';
import {installReadingForTest} from './install-builtin.ts';
import {
  reserveReadingTranscription,failReadingTranscriptionUpload,getReadingTranscription,
  requestReadingCancellation,ReadingTaskUnconfirmed,
} from '../server/transcription.ts';

test('HTTP cancellation checks active installation before signalling; stale history remains readable',async t=>{
  const root=await mkdtemp(join(tmpdir(),'reading-cancel-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store=new FilesystemSupervisor(root,undefined,undefined,500);
  await installReadingForTest(store);
  const {task:{id},workDir}=await reserveReadingTranscription(store,{
    sourceUrl:'https://www.bilibili.com/video/BV1234567890',title:'历史收据',fileName:'sample.wav',
  });
  await failReadingTranscriptionUpload(store,id,workDir);
  const before=await getReadingTranscription(store,id);
  assert.equal(before.state,'failed');
  assert.deepEqual(await requestReadingCancellation(store,id),{task:before,accepted:false});
  await withCatalogWriteLock(root,async()=>{
    await assert.rejects(requestReadingCancellation(store,id),/store locked/);
  });
  await store.setEnabled('knowledge.reading',false,(await store.status()).token);
  await assert.rejects(requestReadingCancellation(store,id),/reading installation inactive/);
  await store.setEnabled('knowledge.reading',true,(await store.status()).token);
  await assert.rejects(requestReadingCancellation(store,id),ReadingTaskUnconfirmed);
  assert.deepEqual(await getReadingTranscription(store,id),before);
});
