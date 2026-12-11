import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,symlink,readFile,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {HistoryDayInvalid,HistoryInactive,observeIntelligenceHistory,selectIntelligenceDay} from '../src/supervisor/intelligence-history-view.ts';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {appendProductAttempt} from '../plugins/ai-intelligence/src/product-history.ts';
import {acknowledgeCandidate} from '../plugins/ai-intelligence/src/review-ledger.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const now=new Date('2026-12-12T01:00:00.000Z');
async function fixture(root:string){
 const s=new FilesystemSupervisor(root);
 await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));
 await s.setEnabled(manifest.id,true,(await s.status()).token);
 return s;
}
test('history query allows only one real day and uses Beijing calendar',()=>{
 const boundary=new Date('2026-12-10T17:00:00Z');
 assert.equal(selectIntelligenceDay(new URLSearchParams(),boundary),'2026-12-11');
 assert.equal(selectIntelligenceDay(new URLSearchParams('day=2026-12-10'),boundary),'2026-12-10');
 for(const q of ['day=2026-12-12','day=2026-02-30','day=','path=/tmp','day=2026-12-10&day=2026-12-10','day=2026-12-10&url=x'])assert.throws(()=>selectIntelligenceDay(new URLSearchParams(q),boundary),HistoryDayInvalid);
});
test('enabled installation with no archive returns genuine empty view, no archive is created',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-history-'));
 try{
  await assert.rejects(observeIntelligenceHistory(root,'2026-12-10',now),HistoryInactive);
  const s=await fixture(root);
  const view=await observeIntelligenceHistory(root,'2026-12-10',now);
  assert.equal(view.facts.length,0);assert.deepEqual(view.reviews,{});assert.ok(!(await readdir(root)).includes('.kernel-daily'));
  await s.setEnabled(manifest.id,false,(await s.status()).token);
  await assert.rejects(observeIntelligenceHistory(root,'2026-12-10',now),HistoryInactive);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('reads existing fixed archive and review status without publishing or acknowledging',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-history-'));
 try{
  await fixture(root);
  const archive=join(root,'.kernel-daily'),products=join(archive,'product-history'),review=join(archive,'review');
  const a=fixtureWithChatGPT(),b=fixtureWithChatGPT();a.checkedAt='2026-12-10T01:00:00.000Z';b.checkedAt='2026-12-10T17:00:00.000Z';if(b.chatgpt?.ok)b.chatgpt.value.notes[0].title='Updated fixture';
  await appendProductAttempt(products,a);await appendProductAttempt(products,b);
  const first=await observeIntelligenceHistory(root,'2026-12-11',now);
  assert.equal(first.digest.candidates.length,1);const id=first.digest.candidates[0].id;
  assert.equal(first.reviews[id],'pending');assert.ok(!(await readdir(archive)).includes('review'));
  await acknowledgeCandidate(review,first.digest,id,()=>now);
  const second=await observeIntelligenceHistory(root,'2026-12-11',now);
  assert.equal(second.reviews[id],'reviewed');assert.ok(second.facts.some(f=>f.title==='Updated fixture'));
  assert.ok(!(await readdir(archive)).includes('.daily-task.lock'));assert.equal((await readdir(products)).length,2);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('busy publication, symlink and malformed history fail closed',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-history-'));
 try{
  await fixture(root);const archive=join(root,'.kernel-daily'),products=join(archive,'product-history'),lock=join(archive,'.daily-task.lock');
  await mkdir(archive,{mode:0o700});await mkdir(lock,{mode:0o700});
  await assert.rejects(observeIntelligenceHistory(root,'2026-12-10',now));assert.ok((await readdir(archive)).includes('.daily-task.lock'));
  await rm(lock,{recursive:true});await symlink(root,products);
  await assert.rejects(observeIntelligenceHistory(root,'2026-12-10',now),/unsafe intelligence archive/);
  await rm(products);await mkdir(products,{mode:0o700});await writeFile(join(products,'attempt-11111111-1111-1111-1111-111111111111.json'),'{}',{mode:0o600});
  await assert.rejects(observeIntelligenceHistory(root,'2026-12-10',now));assert.ok(!(await readdir(archive)).includes('.daily-task.lock'));
 }finally{await rm(root,{recursive:true,force:true});}
});
