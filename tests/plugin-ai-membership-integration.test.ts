import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile,access,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parseMembershipArticle,MEMBERSHIP_SOURCES,type MembershipSnapshot } from '../plugins/ai-intelligence/src/membership.ts';
import { appendMembershipAttempt,membershipHistoryView } from '../plugins/ai-intelligence/src/membership-history.ts';
import { loadMembershipView,membershipArgs } from '../plugins/ai-intelligence/src/membership-integration.ts';
import { buildIntelligencePackage,renderReport } from '../plugins/ai-intelligence/src/report.ts';
import { refreshIntelligence } from '../plugins/ai-intelligence/src/refresh.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
const snapshot=(day:number,failed=false):MembershipSnapshot=>({schema:1,checkedAt:'2026-12-'+String(day).padStart(2,'0')+'T01:00:00.000Z',sources:MEMBERSHIP_SOURCES.map(s=>failed&&s.id==='go'?{id:s.id,url:s.url,status:'error',error:'HTTP 503'}:parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: $20 per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))});
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-membership-integration-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('explicit history must exist and reading a missing archive does not create it',()=>fixture(async root=>{
 const dir=join(root,'missing');await assert.rejects(loadMembershipView(dir),/ENOENT/);await assert.rejects(access(dir),/ENOENT/);
 assert.equal(membershipArgs([]),undefined);assert.equal(membershipArgs(['--membership-history',dir]),dir);
 for(const bad of [['--membership-history'],['--wrong','dir'],['--membership-history','--other']])assert.throws(()=>membershipArgs(bad),/expected/);
}));
test('combined report includes independent membership timestamp and stale evidence labels',async()=>{
 const view=membershipHistoryView([snapshot(8),snapshot(9,true)]),report=fixtureWithChatGPT();
 const html=renderReport(report,view);
 assert.match(html,/ChatGPT 产品更新/);assert.match(html,/ChatGPT 会员情报/);assert.match(html,/历史有效证据（非当前确认）/);assert.match(html,/成功请求 5\/5/);
 assert.equal((html.match(/<!doctype html>/g)??[]).length,1);assert.doesNotMatch(html,/<script>/);
 const legacy=renderReport(report);assert.doesNotMatch(legacy,/ChatGPT 会员情报/);
});
test('valid archive can build a single standard plugin with no manifest changes',()=>fixture(async root=>{
 const dir=join(root,'archive');await appendMembershipAttempt(dir,snapshot(8));await appendMembershipAttempt(dir,snapshot(9,true));
 const view=await loadMembershipView(dir);assert.ok(view);assert.equal(view.attempts,2);
 const pkg=buildIntelligencePackage(fixtureWithChatGPT(),manifest,view);
 assert.deepEqual(pkg.manifest,manifest);assert.equal(pkg.files.length,1);
 assert.match(Buffer.from(pkg.files[0].content,'base64').toString('utf8'),/ChatGPT 会员情报/);
}));
test('corrupted archive fails instead of silently dropping membership section',()=>fixture(async root=>{
 const dir=join(root,'archive'),path=await appendMembershipAttempt(dir,snapshot(8));await writeFile(path,'{}');
 await assert.rejects(loadMembershipView(dir),/invalid membership snapshot/);
}));
test('installed page refresh incorporates saved membership evidence while preserving activation',()=>fixture(async root=>{
 const manager=new FilesystemSupervisor(join(root,'store')),initial=fixtureWithChatGPT();
 await manager.install(Buffer.from(JSON.stringify(buildIntelligencePackage(initial,manifest))));let s=await manager.status();await manager.setEnabled('ai.intelligence',true,s.token);s=await manager.status();
 const view=membershipHistoryView([snapshot(8),snapshot(9,true)]);
 const result=await refreshIntelligence(manager,manifest,async()=>initial,view);assert.equal(result.changed,true);assert.equal(result.membershipCheckedAt,view.checkedAt);
 assert.deepEqual(await manager.status(),s);assert.match((await manager.preview('ai.intelligence')).html,/ChatGPT 会员情报/);
 const bad=fixtureWithChatGPT();bad.sources[0].latest={ok:false,error:'HTTP 403'};
 const before=await manager.preview('ai.intelligence');await assert.rejects(refreshIntelligence(manager,manifest,async()=>bad,view),/all four release requests/);assert.deepEqual(await manager.preview('ai.intelligence'),before);
}));
