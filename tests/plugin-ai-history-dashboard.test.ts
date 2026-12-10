import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile,access,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixtureWithChatGPT } from './fixtures/ai-release-fixture.ts';
import { appendProductAttempt } from '../plugins/ai-intelligence/src/product-history.ts';
import { historyOptions,loadHistoryDashboard } from '../plugins/ai-intelligence/src/history-dashboard.ts';
import { acknowledgeCandidate } from '../plugins/ai-intelligence/src/review-ledger.ts';
import { buildIntelligencePackage,renderReport } from '../plugins/ai-intelligence/src/report.ts';
import { refreshIntelligenceResilient } from '../plugins/ai-intelligence/src/refresh.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const old=()=>{const r=fixtureWithChatGPT();r.checkedAt='2026-12-10T01:00:00.000Z';return r;};
const newer=()=>{const r=fixtureWithChatGPT();r.checkedAt='2026-12-10T17:00:00.000Z';if(r.chatgpt?.ok)r.chatgpt.value.notes[0].title='New <script>fixture</script>';return r;};
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-history-dashboard-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('history flags support independent archives and reject duplicate or unknown values',()=>{
 assert.deepEqual(historyOptions(['--product-history','p','--review-ledger','l','--membership-history','m']),{products:'p',ledger:'l',membership:'m'});
 for(const args of [['--unknown','x'],['--product-history'],['--review-ledger','a','--review-ledger','b']])assert.throws(()=>historyOptions(args),/invalid or duplicate/);
});
test('explicit missing product archive fails without creating directories',()=>fixture(async root=>{
 const p=join(root,'missing');await assert.rejects(loadHistoryDashboard({products:p}),/ENOENT/);await assert.rejects(access(p),/ENOENT/);
}));
test('dashboard joins saved days and reviewed state without generating or sending notifications',()=>fixture(async root=>{
 const p=join(root,'products'),l=join(root,'ledger');await appendProductAttempt(p,old());await appendProductAttempt(p,newer());
 let view=await loadHistoryDashboard({products:p,ledger:l});assert.ok(view?.latest);assert.equal(view.totalDays,2);assert.equal(view.latest.day,'2026-12-11');assert.equal(view.reviews?.[0].state,'pending');
 await assert.rejects(access(l),/ENOENT/);
 await acknowledgeCandidate(l,view.latest,view.latest.candidates[0].id,()=>new Date('2026-12-11T01:00:00.000Z'));
 view=await loadHistoryDashboard({products:p,ledger:l});assert.ok(view);assert.equal(view.reviews?.[0].state,'reviewed');
 const page=renderReport(newer(),undefined,undefined,undefined,view);
 assert.match(page,/历史档案与待确认情报/);assert.match(page,/已人工确认/);assert.match(page,/New &lt;script&gt;fixture&lt;\/script&gt;/);assert.doesNotMatch(page,/<script>/);
 assert.doesNotMatch(renderReport(newer()),/历史档案与待确认情报/);
}));
test('corrupt receipt is rejected instead of fabricating pending or reviewed state',()=>fixture(async root=>{
 const p=join(root,'products'),l=join(root,'ledger');await appendProductAttempt(p,old());await appendProductAttempt(p,newer());const view=await loadHistoryDashboard({products:p,ledger:l});assert.ok(view?.latest);
 const id=view.latest.candidates[0].id;await acknowledgeCandidate(l,view.latest,id,()=>new Date('2026-12-11T01:00:00.000Z'));await writeFile(join(l,id+'.json'),'{}');
 await assert.rejects(loadHistoryDashboard({products:p,ledger:l}),/invalid review receipt/);
}));
test('existing installed package receives readonly history without changing activation or manifest',()=>fixture(async root=>{
 const p=join(root,'products'),l=join(root,'ledger');await appendProductAttempt(p,old());await appendProductAttempt(p,newer());
 const view=await loadHistoryDashboard({products:p,ledger:l});assert.ok(view);
 const m=new FilesystemSupervisor(join(root,'store'));await m.install(Buffer.from(JSON.stringify(buildIntelligencePackage(old(),manifest))));
 const s=await m.status();await m.setEnabled('ai.intelligence',true,s.token);const before=await m.status();
 await refreshIntelligenceResilient(m,manifest,async()=>newer(),undefined,view);
 assert.deepEqual(await m.status(),before);assert.match((await m.preview('ai.intelligence')).html,/历史档案与待确认情报/);
}));
