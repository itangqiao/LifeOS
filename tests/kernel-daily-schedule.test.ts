import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,readdir,access,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {bindIntelligenceJob} from '../src/supervisor/kernel-scheduled-task.ts';
import {approveIntelligenceSchedule,revokeIntelligenceSchedule,dispatchAuthorizedIntelligenceJob,reconcileIntelligenceSchedule} from '../src/supervisor/kernel-schedule-authority.ts';
import {listKernelTasks,requestIntelligenceTaskCancellation} from '../src/supervisor/kernel-intelligence-task.ts';
import {buildIntelligencePackage} from '../plugins/ai-intelligence/src/report.ts';
import {MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot} from '../plugins/ai-intelligence/src/membership.ts';
import {fixtureWithChatGPT} from './fixtures/ai-release-fixture.ts';
import manifest from '../plugins/ai-intelligence/manifest.json' with {type:'json'};
const clock=()=>new Date('2026-12-11T00:00:01.000Z');
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
export function dailyMembershipFixture():MembershipSnapshot{return {schema:1,checkedAt:clock().toISOString(),sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: $20 per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))};}
async function setup(root:string){const s=new FilesystemSupervisor(root);await s.install(Buffer.from(JSON.stringify(buildIntelligencePackage(fixtureWithChatGPT(),manifest))));await s.setEnabled(manifest.id,true,(await s.status()).token);return s;}
function product(){const p=fixtureWithChatGPT();p.checkedAt=clock().toISOString();return p;}
async function fixture(fn:(root:string,s:FilesystemSupervisor)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-daily-schedule-'));try{await fn(root,await setup(root));}finally{await rm(root,{recursive:true,force:true});}}
test('daily worker refuses old refresh approval, then archives/report/inbox/page with a single authorized receipt',()=>fixture(async(root,s)=>{
 const binding=await bindIntelligenceJob(root),old=await approveIntelligenceSchedule(root,binding.revision);
 await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data:{...binding,grantId:old.id}},async()=>assert.fail(),clock,{},true),/daily report and inbox approval/);
 await revokeIntelligenceSchedule(root,old.id);
 const g=await approveIntelligenceSchedule(root,binding.revision,'daily-local-inbox'),id=randomUUID();
 let products=0,members=0;const done=await dispatchAuthorizedIntelligenceJob(root,{id,data:{...binding,grantId:g.id}},async()=>{products++;return product();},clock,{membership:async()=>{members++;return dailyMembershipFixture();}},true);
 assert.equal(products,1);assert.equal(members,1);assert.equal(done.daily?.status,'complete');assert.equal(done.daily?.day,'2026-12-11');assert.equal(done.daily?.published,0);
 const r=(await listKernelTasks(root))[0];assert.equal(r.id,id);assert.equal(r.mode,'daily');assert.equal(r.state,'succeeded');
 const dest=join(root,'.kernel-daily');assert.equal((await readdir(join(dest,'product-history'))).length,1);assert.equal((await readdir(join(dest,'membership-history'))).length,1);const reports=await readdir(join(dest,'reports'));assert.equal(reports.length,1);assert.match(await readFile(join(dest,'reports',reports[0]),'utf8'),/AI 每日情报/);
 assert.match((await s.preview(manifest.id)).html,/历史档案与待确认情报/);
 await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data:{...binding,grantId:g.id}},async()=>assert.fail(),clock,{},true),/already claimed/);
}));
test('daily cancellation and revocation before commit leave no daily archives or page mutation',async()=>{
 for(const action of ['cancel','revoke'] as const)await fixture(async(root,s)=>{
  const b=await bindIntelligenceJob(root),g=await approveIntelligenceSchedule(root,b.revision,'daily-local-inbox'),id=randomUUID(),before=await s.staticRefreshPlan(manifest.id);
  await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id,data:{...b,grantId:g.id}},async()=>{if(action==='cancel')await requestIntelligenceTaskCancellation(root,id);else await revokeIntelligenceSchedule(root,g.id);return product();},clock,{membership:async()=>dailyMembershipFixture()},true),/result not successful/);
  await assert.rejects(access(join(root,'.kernel-daily')),/ENOENT/);assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,before.sha256);assert.equal((await listKernelTasks(root))[0].state,action==='cancel'?'cancelled':'unconfirmed');
 });
});
test('daily inbox failure retains archives and report without declaring success or replaying',()=>fixture(async(root,s)=>{
 const {mkdir,writeFile}=await import('node:fs/promises');const dest=join(root,'.kernel-daily');await mkdir(dest,{mode:0o700});await mkdir(join(dest,'inbox'),{mode:0o700});await mkdir(join(dest,'inbox','.lock'),{mode:0o700});
 const b=await bindIntelligenceJob(root),g=await approveIntelligenceSchedule(root,b.revision,'daily-local-inbox'),id=randomUUID(),before=await s.staticRefreshPlan(manifest.id);
 await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id,data:{...b,grantId:g.id}},async()=>product(),clock,{membership:async()=>dailyMembershipFixture()},true),/result not successful/);
 assert.equal((await listKernelTasks(root))[0].state,'unconfirmed');assert.equal((await readdir(join(dest,'reports'))).length,1);assert.equal((await s.staticRefreshPlan(manifest.id)).sha256,before.sha256);
 await assert.rejects(dispatchAuthorizedIntelligenceJob(root,{id:randomUUID(),data:{...b,grantId:g.id}},async()=>assert.fail(),clock,{},true),/already claimed/);
}));

test('worker registration cannot silently adopt a different grant',()=>fixture(async(root)=>{const b=await bindIntelligenceJob(root),old=await approveIntelligenceSchedule(root,b.revision);await revokeIntelligenceSchedule(root,old.id);const next=await approveIntelligenceSchedule(root,b.revision,'daily-local-inbox');let registrations=0,removals=0;const boss={createQueue:async()=>{},schedule:async()=>{registrations++;},unschedule:async()=>{removals++;},work:async()=>{}};assert.deepEqual(await reconcileIntelligenceSchedule(root,boss,false,old.id),{scheduled:false});assert.equal(registrations,0);assert.equal(removals,0);assert.deepEqual(await reconcileIntelligenceSchedule(root,boss,true,next.id),{scheduled:true});assert.equal(registrations,1);}));
