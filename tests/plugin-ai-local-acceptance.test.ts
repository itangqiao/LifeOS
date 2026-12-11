import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,mkdir,access,readdir,readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { MEMBERSHIP_SOURCES,parseMembershipArticle,type MembershipSnapshot } from '../plugins/ai-intelligence/src/membership.ts';
import { runDailyTask } from '../plugins/ai-intelligence/src/daily-task.ts';
import { loadHistoryDashboard } from '../plugins/ai-intelligence/src/history-dashboard.ts';
import { loadMembershipView } from '../plugins/ai-intelligence/src/membership-integration.ts';
import { readLocalInbox } from '../plugins/ai-intelligence/src/local-inbox.ts';
import { buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
import { refreshIntelligenceResilient } from '../plugins/ai-intelligence/src/refresh.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
const exec=promisify(execFile);
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const t1='2026-12-10T12:00:00.000Z',t2='2026-12-10T13:00:00.000Z',t3='2026-12-10T14:00:00.000Z',now=()=>new Date('2026-12-10T15:00:00.000Z');
const day='2026-12-10';
const titles={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT and Codex usage limits'};
function product(at:string,title:string){const r=fixtureWithChatGPT();r.checkedAt=at;if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title=title;return r;}
function members(at:string):MembershipSnapshot{return {schema:1,checkedAt:at,sources:MEMBERSHIP_SOURCES.map(s=>parseMembershipArticle('<main><h1>'+titles[s.id]+'</h1><article><p>Price: $20 per month.</p><p>Access to eligible features.</p><p>Usage limits may vary by account.</p></article></main>',s))};}
const deps=(at:string,title:string)=>({now,products:async()=>product(at,title),membership:async()=>members(at)});
async function cli(script:string,...args:string[]){
 const path=new URL('../plugins/ai-intelligence/'+script,import.meta.url);
 const {stdout}=await exec(process.execPath,['--experimental-strip-types',path.pathname,...args],{timeout:30000});
 return JSON.parse(stdout);
}
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-ai-acceptance-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('authorized first baseline creates empty readable inbox and installs combined static report',()=>fixture(async root=>{
 const result=await runDailyTask({root,confirmed:true,publishInbox:true},deps(t1,'Original'));
 assert.deepEqual(result.inbox,[{day,status:'complete',published:0,existing:0,truncated:false}]);
 const opts={products:join(root,'product-history'),membership:join(root,'membership-history'),inbox:join(root,'inbox'),ledger:join(root,'review')};
 const history=await loadHistoryDashboard(opts),membership=await loadMembershipView(opts.membership);
 assert.ok(history);assert.deepEqual(history.inbox,[]);assert.ok(membership);
 const m=new FilesystemSupervisor(join(root,'store'));
 await m.install(Buffer.from(JSON.stringify(buildIntelligencePackage(product(t1,'Original'),manifest,membership,undefined,undefined,history))));
 const s=await m.status();await m.setEnabled('ai.intelligence',true,s.token);
 const page=(await m.preview('ai.intelligence')).html;
 assert.match(page,/ChatGPT 会员情报/);assert.match(page,/历史档案与待确认情报/);assert.match(page,/暂无已入箱情报/);
}));
test('local task to failed inbox to real offline CLI replay and review to installed page refresh',()=>fixture(async root=>{
 await runDailyTask({root,confirmed:true,publishInbox:true},deps(t1,'Original'));
 const opts={products:join(root,'product-history'),membership:join(root,'membership-history'),inbox:join(root,'inbox'),ledger:join(root,'review')};
 const manager=new FilesystemSupervisor(join(root,'store'));
 await manager.install(Buffer.from(JSON.stringify(buildIntelligencePackage(product(t1,'Original'),manifest,await loadMembershipView(opts.membership),undefined,undefined,await loadHistoryDashboard(opts)))));
 const initial=await manager.status();await manager.setEnabled('ai.intelligence',true,initial.token);const enabled=await manager.status();
 const lock=join(opts.inbox,'.lock');await mkdir(lock);
 const result=await runDailyTask({root,confirmed:true,publishInbox:true},deps(t2,'Changed fixture'));
 assert.equal(result.inbox?.[0].status,'failed');assert.equal(result.candidateCount,1);await access(result.output);
 await access(lock);await rm(lock,{recursive:true});
 const replay=await cli('daily-task-cli.ts','replay-inbox',root,day,'--confirm-local-inbox');
 assert.equal(replay.status,'complete');assert.equal(replay.published,1);
 const retry=await cli('daily-task-cli.ts','replay-inbox',root,day,'--confirm-local-inbox');
 assert.equal(retry.published,0);assert.equal(retry.existing,1);
 const listed=await cli('history-review-cli.ts','list',opts.products,opts.ledger,day,'--membership-history',opts.membership);
 assert.equal(listed.pending,1);const id=result.candidateIds[0];assert.equal(listed.items[0].candidate.id,id);
 const ack=await cli('history-review-cli.ts','ack',opts.products,opts.ledger,day,id,'--confirm-review','--membership-history',opts.membership);
 assert.equal(ack.created,true);
 assert.equal((await readLocalInbox(opts.inbox)).length,1);assert.equal((await readdir(opts.products)).length,2);assert.equal((await readdir(join(root,'reports'))).length,2);
 const history=await loadHistoryDashboard(opts),membership=await loadMembershipView(opts.membership);assert.ok(history);
 const fresh=await refreshIntelligenceResilient(manager,manifest,async()=>product(t3,'Changed fixture'),membership,history);
 assert.equal(fresh.changed,true);assert.deepEqual(await manager.status(),enabled);
 const page=(await manager.preview('ai.intelligence')).html;
 assert.match(page,/Changed fixture/);assert.match(page,/已人工确认/);assert.match(page,/已写入本地收件箱 1 条/);
 assert.doesNotMatch(page,/<script>/);
 const failed=product('2026-12-10T15:00:00.000Z','Unavailable');
 for(const s of failed.sources){s.latest={ok:false,error:'HTTP 403'};s.recent={ok:false,error:'HTTP 403'};}
 failed.chatgpt={ok:false,error:'HTTP 503'};
 await assert.rejects(refreshIntelligenceResilient(manager,manifest,async()=>failed,membership,history),/all product sources failed/);
 assert.equal((await manager.preview('ai.intelligence')).html,page);
}));
