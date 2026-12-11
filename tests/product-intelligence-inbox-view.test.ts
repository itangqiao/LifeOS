import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,access,readFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {observeIntelligenceInbox,InboxInactive} from '../src/supervisor/intelligence-inbox-view.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {buildDailyDigest} from '../plugins/ai-intelligence/src/daily-digest.ts';
import {makeProductAttempt} from '../plugins/ai-intelligence/src/product-history.ts';
import {publishLocalInbox} from '../plugins/ai-intelligence/src/local-inbox.ts';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
async function fixture(fn:(root:string,m:FilesystemSupervisor)=>Promise<void>){
 const root=await mkdtemp(join(tmpdir(),'lifeos-inbox-view-'));
 try{const m=new FilesystemSupervisor(root);await m.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));await m.setEnabled('ai.intelligence',true,(await m.status()).token);await fn(root,m);}finally{await rm(root,{recursive:true,force:true});}
}
test('native inbox reads existing receipts and blocks after disable; empty read creates no archive',()=>fixture(async(root,m)=>{
 const before=await observeIntelligenceInbox(root);assert.equal(before.initialized,false);assert.deepEqual(before.rows,[]);await assert.rejects(access(join(root,'.kernel-daily')),/ENOENT/);
 const first=fixtureWithChatGPT();first.checkedAt='2026-12-10T01:00:00.000Z';const second=fixtureWithChatGPT();second.checkedAt='2026-12-10T17:00:00.000Z';if(second.chatgpt?.ok)second.chatgpt.value.notes[0].title='Native inbox fixture';
 const digest=buildDailyDigest('2026-12-11',[first,second].map(makeProductAttempt));assert.equal(digest.candidates.length,1);
 await mkdir(join(root,'.kernel-daily'),{mode:0o700});await publishLocalInbox(join(root,'.kernel-daily','inbox'),digest,true,()=>new Date('2026-12-11T03:00:00.000Z'));
 const view=await observeIntelligenceInbox(root);assert.equal(view.initialized,true);assert.equal(view.rows.length,1);assert.equal(view.rows[0].title,'Native inbox fixture');
 await m.setEnabled('ai.intelligence',false,(await m.status()).token);await assert.rejects(observeIntelligenceInbox(root),InboxInactive);
}));
test('inbox refuses symlinked archive',()=>fixture(async root=>{
 await mkdir(join(root,'elsewhere'),{mode:0o700});await symlink(join(root,'elsewhere'),join(root,'.kernel-daily'));
 await assert.rejects(observeIntelligenceInbox(root),/unsafe intelligence archive/);
}));
