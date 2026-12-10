import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm,readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
import { refreshIntelligence } from '../plugins/ai-intelligence/src/refresh.ts';
import { fixtureReport } from './fixtures/ai-release-fixture.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
const id='ai.intelligence';
const next=()=>{const r=fixtureReport();r.checkedAt='2026-12-10T13:00:00.000Z';for(const s of r.sources)if(s.latest.ok)s.latest.value.title='Refreshed fixture stable';return r;};
const bytes=(report=fixtureReport(),m:unknown=manifest)=>Buffer.from(JSON.stringify(buildIntelligencePackage(report,m)));
async function fixture(fn:(m:FilesystemSupervisor,root:string)=>Promise<void>){
 const root=await mkdtemp(join(tmpdir(),'lifeos-intel-refresh-'));
 try{const m=new FilesystemSupervisor(root);await m.install(bytes());const s=await m.status();await m.setEnabled(id,true,s.token);await fn(m,root);}finally{await rm(root,{recursive:true,force:true});}
}
test('atomic refresh keeps activation token, manifest, installation and uninstall plan unchanged',()=>fixture(async(m,root)=>{
 const before=await m.status(),plan=await m.plan(id),old=await m.staticRefreshPlan(id);
 const result=await refreshIntelligence(m,manifest,async()=>next());
 assert.equal(result.changed,true);assert.notEqual(result.sha256,old.sha256);
 assert.deepEqual(await m.status(),before);assert.deepEqual(await m.plan(id),plan);
 assert.match((await m.preview(id)).html,/Refreshed fixture stable/);
 const [folder]=await readdir(join(root,'installed'));
 assert.deepEqual(await readdir(join(root,'installed',folder,'payload','dist')),['index.html']);
 assert.equal((await refreshIntelligence(m,manifest,async()=>next())).changed,false);
}));
test('incomplete collection retains last good page',()=>fixture(async m=>{
 const old=await m.preview(id),r=next();r.sources[0].latest={ok:false,error:'HTTP 503'};
 await assert.rejects(refreshIntelligence(m,manifest,async()=>r),/all four release requests/);
 assert.deepEqual(await m.preview(id),old);
}));
test('stale page hash prevents competing refresh from overwriting current snapshot',()=>fixture(async m=>{
 const old=await m.staticRefreshPlan(id);
 await m.refreshStaticPage(bytes(next()),old);
 await assert.rejects(m.refreshStaticPage(bytes(),old),/stale page content/);
 assert.match((await m.preview(id)).html,/Refreshed fixture stable/);
}));
test('activation changes during collection invalidate refresh and disabled page refuses plan',()=>fixture(async m=>{
 await assert.rejects(refreshIntelligence(m,manifest,async()=>{
  const s=await m.status();await m.setEnabled(id,false,s.token);return next();
 }),/stale activation state/);
 await assert.rejects(m.staticRefreshPlan(id),/inactive/);
 const s=await m.status();await m.setEnabled(id,true,s.token);
 assert.doesNotMatch((await m.preview(id)).html,/Refreshed fixture stable/);
}));
test('refresh refuses changed manifest and declared resources; existing snapshot remains intact',()=>fixture(async m=>{
 const plan=await m.staticRefreshPlan(id);
 await assert.rejects(m.refreshStaticPage(bytes(next(),{...manifest,version:'0.2.0'}),plan),/manifest mismatch/);
 await assert.rejects(m.refreshStaticPage(bytes(next(),{...manifest,resources:[{kind:'file',key:'notes',retention:'business'}]}),plan),/stateless/);
 assert.equal((await m.staticRefreshPlan(id)).sha256,plan.sha256);
}));

test('failed official ChatGPT notes collection retains prior installed report',()=>fixture(async m=>{
 const old=await m.preview(id),r=next();r.chatgpt={ok:false,error:'HTTP 503'};
 await assert.rejects(refreshIntelligence(m,manifest,async()=>r),/ChatGPT release notes collection failed/);
 assert.deepEqual(await m.preview(id),old);
}));
