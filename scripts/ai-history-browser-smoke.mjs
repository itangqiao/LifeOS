import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,mkdir,rmdir} from 'node:fs/promises';
if(process.env.GITHUB_ACTIONS!=='true'||!process.env.LIFEOS_BROWSER_TOOLS||!process.env.LIFEOS_PLUGIN_HOME||!process.argv[2])throw Error('CI only');
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const dates=JSON.parse(await readFile(process.argv[2],'utf8'));
const base='http://127.0.0.1:43127',api=base+'/api/intelligence-history',path=base+'/apps/ai.intelligence/history';
const browser=await chromium.launch({headless:true});
async function newLightDesktopPage(){
 const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 // Standalone archive pages omit the shell's theme controls. Use the same
 // preference as the product and verify it has actually been applied.
 await page.addInitScript(()=>localStorage.setItem('lifeos-theme','light'));
 return page;
}
async function openLightPage(page,url){
 await page.goto(url);
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
}
try{
 const res=await fetch(api+'?day='+dates.second);assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');
 const view=await res.json();assert.equal(view.digest.candidates.length,1);
 const inboxResponse=await fetch(base+'/api/intelligence-inbox');assert.equal(inboxResponse.status,200);const inbox=await inboxResponse.json();
 assert.equal(inbox.rows.length,1);
 const candidate=view.digest.candidates[0],receipt=inbox.rows[0];
 assert.deepEqual([receipt.id,receipt.day,receipt.source,receipt.title,receipt.date,receipt.precision],[candidate.id,view.day,candidate.event.source,candidate.event.title,candidate.event.date,candidate.event.precision]);
 for(const query of ['?path=/tmp','?day=2026-02-30','?day='+dates.first+'&day='+dates.second])assert.equal((await fetch(api+query)).status,400);
 assert.equal((await fetch(api,{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 for(const width of [1440]){
  const page=await newLightDesktopPage();
  await openLightPage(page,path);
  const region=page.getByRole('region',{name:'原生 AI 情报工作区'});
  const date=region.getByLabel('日报观测日期');
  await date.waitFor();await region.getByText('当日暂无采集记录。请选择已有观测日。',{exact:true}).waitFor();
  await date.selectOption(dates.second);
  const detail=region.getByRole('article',{name:'情报详情'});await detail.getByRole('heading',{name:/Native history fixture/}).waitFor();
  const link=detail.getByRole('link',{name:/ChatGPT 官方更新说明/});assert.equal(await link.getAttribute('href'),'https://help.openai.com/en/articles/6825453-chatgpt-release-notes');assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await page.evaluate(()=>document.body.dataset.executed),undefined);
  await region.getByLabel('日报主题').selectOption('Codex');await region.getByText('没有符合条件的情报。',{exact:true}).waitFor();
  await region.getByLabel('日报主题').selectOption('ChatGPT');await region.getByLabel('搜索日报情报').fill('absent');await region.getByText('没有符合条件的情报。',{exact:true}).waitFor();
  await region.getByLabel('搜索日报情报').fill('Native history');await detail.getByRole('heading',{name:/Native history fixture/}).waitFor();
  await region.getByLabel('搜索日报情报').fill('');
  await date.selectOption(dates.first);await date.waitFor();
  await region.getByRole('button',{name:'当日采集证据'}).click();
  await detail.getByRole('heading',{name:'Fixture ChatGPT update',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width);
  await openLightPage(page,base+'/apps/ai.intelligence/inbox');
  const inboxRegion=page.getByRole('region',{name:'本地情报收件箱'});
  await inboxRegion.getByText(receipt.title,{exact:true}).waitFor();
  await inboxRegion.getByLabel('观测日期',{exact:true}).selectOption(receipt.day);
  await inboxRegion.getByLabel('情报来源',{exact:true}).selectOption(receipt.source);
  await inboxRegion.getByText(receipt.title,{exact:true}).waitFor();
  assert.equal(await inboxRegion.locator('article script').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'inbox overflow at '+width);
  await inboxRegion.getByRole('link',{name:'返回 AI 情报',exact:true}).click();
  await page.waitForURL(base+'/apps/ai.intelligence');
  const workspace=page.getByRole('region',{name:'AI 情报工作区'});await workspace.waitFor();
  await workspace.getByRole('button',{name:'收件箱',exact:true}).click();
  const embedded=page.getByRole('region',{name:'本地情报收件箱'});await embedded.getByText(receipt.title,{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'embedded inbox overflow at '+width);
  await workspace.getByRole('button',{name:'历史与日报',exact:true}).click();
  const embeddedHistory=page.getByRole('region',{name:'原生 AI 情报工作区'});
  const embeddedDate=embeddedHistory.getByLabel('日报观测日期');await embeddedDate.waitFor();
  await embeddedDate.selectOption(dates.second);
  await embeddedHistory.getByRole('article',{name:'情报详情'}).getByRole('heading',{name:/Native history fixture/}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'embedded history overflow at '+width);
  console.log('Native AI history and inbox same persisted candidate passed width '+width);
  await page.close();
 }
 const page=await newLightDesktopPage();
 await openLightPage(page,path);const region=page.getByRole('region',{name:'原生 AI 情报工作区'});await region.getByLabel('日报观测日期').waitFor();
 const lock=join(process.env.LIFEOS_PLUGIN_HOME,'.kernel-daily','.daily-task.lock');await mkdir(lock,{mode:0o700});
 try{
  assert.equal((await fetch(api)).status,503);await region.getByRole('button',{name:'重新读取档案'}).click();await region.getByRole('alert').waitFor();
 }finally{await rmdir(lock);}
 await region.getByRole('button',{name:'重新读取档案'}).click();await region.getByLabel('日报观测日期').waitFor();
 const state=await (await fetch(base+'/api/plugins')).json();
 const changed=await fetch(base+'/api/plugins?action=activate',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({id:'ai.intelligence',enabled:false,token:state.token})});
 assert.equal(changed.status,200);assert.equal((await fetch(api)).status,403);assert.equal((await fetch(base+'/api/intelligence-inbox')).status,403);
 await page.reload();
 await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();assert.equal(await region.count(),0);
 console.log('Native AI history: invalid query, cross-site, busy archive/recovery and disable gate passed.');
}finally{await browser.close();}
