import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,symlink,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {packDirectory} from '../../../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {archive,Conflict,InvalidImport} from '../archive.ts';

const id='knowledge.reading';
const sourceUrl='https://www.bilibili.com/video/BV1234567890';
const note={sourceUrl,observedUrl:sourceUrl+'/?spm=abc',noteUrl:'https://www.biji.com/mine/notes/test-1',
  title:'示例',original:'[00:00 - 00:01] 示例\n',summary:'摘要',confirmed:true};

async function seedLegacy(store:FilesystemSupervisor){
  await store.withReadingNotes(async dir=>writeFile(join(dir,'notes-v1.json'),JSON.stringify([{key:'BV1234567890:1',sourceUrl,title:note.title,original:note.original,summary:note.summary,providerNoteId:'test-1',savedAt:'2026-12-13T00:00:00.000Z'}]),{mode:0o600,flag:'wx'}));
}
const localNote={sourceKind:'subtitle-file',sourceUrl:sourceUrl+'?p=2',title:'本地字幕',fileName:'sample.srt',segments:[{startMs:0,endMs:1200,text:'字幕正文'}],confirmed:true};

async function setup(t:import('node:test').TestContext){
  const root=await mkdtemp(join(tmpdir(),'reading-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const store=new FilesystemSupervisor(root,undefined,undefined,500);
  const pkg=Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package')));
  const enable=async (value=true)=>store.setEnabled(id,value,(await store.status()).token);
  const access=(body?:unknown)=>store.withReadingNotes((dir,rev)=>archive(dir,rev,body));
  await store.install(pkg);
  await assert.rejects(access(),/inactive/);
  await enable();
  return {store,pkg,enable,access,root,revision:(await access()).revision};
}

test('reading survives restart and keep/reinstall, rejects stale sessions, requires exact purge confirmation',async t=>{
  const {store,pkg,enable,access,root,revision}=await setup(t);
  await seedLegacy(store);
  assert.equal((await new FilesystemSupervisor(root).withReadingNotes((dir,rev)=>archive(dir,rev))).rows[0].original,note.original);
  await enable(false);
  await assert.rejects(access(),/inactive/);
  await enable();
  await assert.rejects(access({...localNote,revision}),Conflict);
  await store.uninstall(id,{token:(await store.plan(id)).token,data:'keep'});
  await assert.rejects(access(),/inactive/);
  await store.install(pkg);await enable();
  assert.equal((await access()).rows[0].summary,note.summary);
  const token=(await store.plan(id)).token;
  await assert.rejects(store.uninstall(id,{token,data:'purge',confirmPurge:'wrong'}),/second confirmation/);
  await store.uninstall(id,{token,data:'purge',confirmPurge:id});
  await store.install(pkg);await enable();
  assert.deepEqual((await access()).rows,[]);
});
test('legacy provider is read-only, malformed imports and duplicates fail closed',async t=>{
  const {access,revision,store}=await setup(t);
  await seedLegacy(store);
  const before=(await access()).rows;
  for(const change of [{},{observedUrl:sourceUrl+'?p=2'},{noteUrl:'https://www.biji.com.invalid/mine/notes/abc'},{original:note.summary},{summary:''}]){
    await assert.rejects(access({...note,revision,...change}),InvalidImport);
  }
  assert.deepEqual((await access()).rows,before);
  await assert.rejects(access({...localNote,revision,confirmed:false}),Conflict);
  await access({...localNote,revision});
  await assert.rejects(access({...localNote,revision}),Conflict);
  await assert.rejects(access({...localNote,revision,sourceUrl}),Conflict);
  assert.equal((await access()).rows.length,2);
});
test('archive refuses links and corrupt records without overwriting',async t=>{
  const {access,store,root,revision}=await setup(t);
  const path=await store.withReadingNotes(async dir=>join(dir,'notes-v1.json'));
  await symlink(join(root,'missing'),path);
  await assert.rejects(access({...note,revision}),/unsafe archive/);
  await rm(path);
  await writeFile(path,'{',{mode:0o600});
  await assert.rejects(access({...note,revision}));
  assert.equal(await readFile(path,'utf8'),'{');
});

test('subtitle file records preserve segments and deduplicate against provider notes',async t=>{
  const {access,revision,store}=await setup(t);
  await seedLegacy(store);
  const subtitle={sourceKind:'subtitle-file',sourceUrl:sourceUrl+'?p=2',title:'本地字幕',fileName:'sample.srt',
    segments:[{startMs:0,endMs:1200,text:'字幕正文'}],confirmed:true};
  const saved=await access({...subtitle,revision});
  assert.equal(saved.rows[0].sourceKind,'subtitle-file');
  assert.equal(saved.rows[0].original,'[00:00:00.000 - 00:00:01.200] 字幕正文\n');
  assert.deepEqual(saved.rows[0].segments,subtitle.segments);
  await assert.rejects(access({...subtitle,revision}),Conflict);
  await assert.rejects(access({...subtitle,revision,sourceUrl}),Conflict);
  await assert.rejects(access({...subtitle,revision,segments:[{startMs:2,endMs:1,text:'bad'}]}),InvalidImport);
  assert.equal((await access()).rows.length,2);
});

test('whisper transcription records preserve engine metadata and timestamped segments',async t=>{
  const {access,revision}=await setup(t);
  const saved=await access({sourceKind:'whisper',sourceUrl,title:'本地转写',fileName:'lecture.mp4',
    segments:[{startMs:0,endMs:2500,text:'本地语音转写'}],
    transcription:{engine:'whisper.cpp',engineVersion:'1.9.6',model:'ggml-small.bin'},confirmed:true,revision});
  assert.equal(saved.rows[0].sourceKind,'whisper');
  assert.equal(saved.rows[0].original,'[00:00:00.000 - 00:00:02.500] 本地语音转写\n');
  assert.deepEqual(saved.rows[0].transcription,{engine:'whisper.cpp',engineVersion:'1.9.6',model:'ggml-small.bin'});
  await assert.rejects(access({sourceKind:'whisper',sourceUrl:sourceUrl+'?p=2',title:'bad',fileName:'x.mp4',
    segments:[{startMs:0,endMs:100,text:'bad'}],transcription:{engine:'other',engineVersion:'1.0.0',model:'x'},confirmed:true,revision}),InvalidImport);
});

test('whisper model basenames survive archive reload; unsafe path names cannot mutate the archive',async t=>{
  const {access,revision,root}=await setup(t);
  const models=['ggml-base.bin','ggml-small.bin','ggml-medium.bin','ggml-large-v3-turbo.bin','ggml-small-q5_1.bin'];
  const entry=(model:string,part:number)=>({sourceKind:'whisper',sourceUrl:sourceUrl+'?p='+part,
    title:'模型回归',fileName:'lecture.mp4',segments:[{startMs:0,endMs:2500,text:'本地语音转写'}],
    transcription:{engine:'whisper.cpp',engineVersion:'1.9.6',model},confirmed:true,revision});
  for(const [index,model] of models.entries()){
    const saved=await access(entry(model,index+2));
    assert.equal(saved.rows[0].transcription?.model,model);
  }
  const reopened=new FilesystemSupervisor(root);
  const before=(await reopened.withReadingNotes((dir,rev)=>archive(dir,rev))).rows;
  assert.deepEqual(before.map(row=>row.transcription?.model),[...models].reverse());
  assert.ok(before.every(row=>row.original==='[00:00:00.000 - 00:00:02.500] 本地语音转写\n'));
  for(const model of ['../model.bin','/tmp/model.bin','dir\\model.bin','model\u0000.bin','model\n.bin','model\u007f.bin','.','..','','   ','a'.repeat(181)]){
    await assert.rejects(access(entry(model,20)),InvalidImport);
  }
  assert.deepEqual((await reopened.withReadingNotes((dir,rev)=>archive(dir,rev))).rows,before);
});

test('reopen literal historical caption text, preserve old rows and reject duplicates unchanged',async t=>{
  const {store,access,root,revision}=await setup(t);
  const first=await access({...localNote,revision});
  const old={...first.rows[0],segments:[{startMs:0,endMs:1200,text:'<x>'}],original:'[00:00:00.000 - 00:00:01.200] <x>\n'};
  const file=await store.withReadingNotes(async dir=>join(dir,'notes-v1.json'));
  const bytes=JSON.stringify([old]);
  await writeFile(file,bytes);
  const reopen=()=>new FilesystemSupervisor(root).withReadingNotes((dir,rev)=>archive(dir,rev));
  assert.deepEqual((await reopen()).rows,[old]);
  assert.equal(await readFile(file,'utf8'),bytes);
  const input={...localNote,sourceUrl,revision,segments:[{startMs:0,endMs:1,text:'&amp;lt;x&amp;gt;'}]};
  const saved=await access(input);
  assert.deepEqual(saved.rows[1],old);
  assert.deepEqual(saved.rows[0].segments,input.segments);
  const after=await readFile(file);
  await assert.rejects(access(input),Conflict);
  assert.deepEqual((await reopen()).rows,saved.rows);
  assert.deepEqual(await readFile(file),after);
});

test('a later import leaves a differing historical original intact on disk',async t=>{
  const {store,access,revision}=await setup(t);
  const {rows}=await access({...localNote,revision});
  const file=await store.withReadingNotes(async dir=>join(dir,'notes-v1.json'));
  const old=JSON.stringify({...rows[0],original:'旧版 <原文> &lt;'},null,2);
  await writeFile(file,' [ '+old+' ]\n');
  assert.equal((await access()).rows.length,1);
  await access({...localNote,sourceUrl,revision});
  assert.ok((await readFile(file,'utf8')).endsWith(', '+old+' ]\n'));
  assert.equal((await access()).rows.length,2);
});
