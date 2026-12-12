import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEOS_CHROMIUM_PATH});
try{
 for(const width of [1280,390]){
  const page=await browser.newPage({viewport:{width,height:860}});
  page.setDefaultTimeout(7500);
  let mode='fail',requests=0,release;
  const hold=new Promise(resolve=>{release=resolve});
  await page.route('**/api/plugins?health=static',route=>route.fulfill({json:{}}));
  await page.route('**/api/plugins',async route=>{
   requests++;
   if(mode==='fail')return route.fulfill({status:500,json:{error:'fixture'}});
   if(mode==='retry')await hold;
   const statuses=mode==='ready'?[{effective:true,manifest:{id:'ai.intelligence',kind:'native',name:'AI 产品情报',entrypoints:{ui:'index.html'}}}]:[];
   return route.fulfill({json:{statuses}});
  });
  await page.goto(process.env.LIFEOS_WORKBENCH_URL||'http://127.0.0.1:3000/');
  const nav=page.getByRole('navigation',{name:'已启用应用'});
  const retry=page.getByRole('button',{name:'重试读取应用'});
  await retry.waitFor();
  assert.match(await nav.textContent(),/应用列表读取失败/);
  assert.doesNotMatch(await nav.textContent(),/暂无已启用应用/);
  const before=requests;
  mode='retry';
  await retry.click();
  const pending=page.getByRole('button',{name:'重试中…'});
  await pending.waitFor();
  assert.equal(await pending.isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'刷新',exact:true}).isDisabled(),true);
  release();
  await pending.waitFor({state:'detached'});
  assert.equal(requests,before+1);
  assert.match(await nav.textContent(),/暂无已启用应用/);
  mode='ready';
  await page.getByRole('button',{name:'刷新',exact:true}).click();
  await nav.getByRole('link',{name:'AI 产品情报'}).waitFor();
  assert.equal(await retry.count(),0);
  console.log(width,'500 → retry → empty → enabled passed');
  await page.close();
 }
}finally{await browser.close()}
