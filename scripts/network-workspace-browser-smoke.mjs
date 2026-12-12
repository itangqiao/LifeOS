import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,stat} from 'node:fs/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:43127',root=process.env.LIFEOS_PLUGIN_HOME,id='network.diagnostics';
assert.ok(root&&process.argv[2]);
const manager=new FilesystemSupervisor(root,undefined,undefined,500);
const stage=(name)=>console.log('Network workspace stage: '+name);
stage('install fixture');
await manager.install(await readFile(process.argv[2]));
await manager.setEnabled(id,true,(await manager.status()).token);
stage('launch Chromium');
const browser=await chromium.launch({headless:true,timeout:30000});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(30000);
 stage('open workspace');
 await page.goto(base+'/apps/'+id);
 const workspace=page.getByRole('region',{name:'网络诊断工作区'});
 const frame=page.locator('iframe[title="网络诊断中心 应用页面"]');
 await frame.waitFor();
 await workspace.getByRole('button',{name:'实时诊断',exact:true}).click();
 const region=page.getByRole('region',{name:'网络诊断',exact:true});
 const start=region.getByRole('button',{name:'开始检测',exact:true});
 await start.waitFor();
 assert.equal(await frame.count(),0);
 stage('preview and cancel');
 // Preview is a real host request, with no network collection before confirmation.
 await start.click();
 const confirm=region.getByRole('button',{name:'确认执行',exact:true});
 await confirm.waitFor();
 await region.getByRole('button',{name:'取消',exact:true}).click();
 assert.equal(await confirm.count(),0);
 const preview=page.waitForResponse(r=>r.url()===base+'/api/network-task'&&r.request().method()==='POST'&&r.status()===201);
 await start.click();
 const plan=await (await preview).json();
 assert.deepEqual(plan.request,{kind:'basic'});assert.equal(plan.state,'preview');assert.equal(plan.events.length,0);
 await confirm.waitFor();
 stage('confirm real runner');
 // Real runner collection, no proxy/third-party remote probe consent.
 // Chromium's application already consumes the POST response body. Reading
 // it again via Playwright/CDP has intermittently hung after response headers.
 // Assert the actual confirmed request and status, the application's own
 // successful response consumption, and the authoritative exact-ID receipt.
 const run=page.waitForResponse(r=>r.url()===base+'/api/network-task'&&r.request().method()==='POST'&&r.request().postDataJSON().action==='run',{timeout:180000});
 await confirm.click();const response=await run;
 assert.deepEqual(response.request().postDataJSON(),{action:'run',id:plan.id,confirm:plan.id});
 assert.equal(response.status(),200,'network runner rejected');
 stage('runner response headers received');
 await region.getByRole('heading',{name:'本机连接',exact:true}).waitFor({timeout:30000});
 // start is enabled only after the run POST has been consumed and the
 // matching terminal receipt is healthy. A failed POST must not be hidden.
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent?.trim()==='开始检测'&&!b.disabled),undefined,{timeout:30000});
 assert.equal(await region.getByText('执行响应未确认；请查看真实任务收据，不要重复提交。',{exact:true}).count(),0);
 stage('runner response received');
 const persisted=await page.request.get(base+'/api/network-task?id='+plan.id,{timeout:15000});
 assert.equal(persisted.status(),200);
 const receipt=await persisted.json();
 assert.equal(receipt.id,plan.id);assert.deepEqual(receipt.request,{kind:'basic'});assert.equal(receipt.revision,plan.revision);
 assert.ok(['completed','partial'].includes(receipt.state));assert.ok(receipt.result?.report?.interfaces?.length>0);
 assert.equal((await stat(join(root,'.kernel-network',plan.id+'.json'))).mode&0o077,0);
 stage('mobile layout and receipt');
 for(const width of [390,320]){
  await page.setViewportSize({width,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const title=page.locator('.app-workspace .topbar strong');
  assert.equal(await title.textContent(),'网络诊断中心');
  assert.ok(await title.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&getComputedStyle(e).textOverflow!=='ellipsis'),'workspace title must remain readable');
 }
 stage('reload and disable gate');
 await page.setViewportSize({width:390,height:844});
 await page.reload();await workspace.getByRole('button',{name:'实时诊断',exact:true}).click();
 await region.getByRole('heading',{name:'本机连接',exact:true}).waitFor();
 await manager.setEnabled(id,false,(await manager.status()).token);
 await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor({timeout:15000});
 assert.equal(await region.count(),0);
 assert.ok(!(await page.request.get(base+'/api/network-task?id='+plan.id)).ok());
 console.log('Network native workspace: real preview, cancel preview, confirmed runner probe, private receipt recovery, mobile and disable gate passed.');
}finally{
 stage('close Chromium');
 await browser.close();
 stage('uninstall fixture');
 const status=await manager.status();if(status.statuses.some(s=>s.manifest.id===id&&s.desiredEnabled))await manager.setEnabled(id,false,status.token);
 const plan=await manager.plan(id);await manager.uninstall(id,{token:plan.token,data:'keep'});
}
