import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEOS_CHROMIUM_PATH});
try{
 const viewports = process.env.LIFEOS_LEGACY_VIEWPORTS === '1'
   ? [[1280,860],[390,860]]
   : [[1440,900],[2560,1440]];
 for(const [width,height] of viewports){
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(7500);
  let writes=0;
  page.on('request',request=>{if(!['GET','HEAD'].includes(request.method()))writes++;});
  const hint=page.getByRole('main').getByRole('link',{name:'前往插件管理'});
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
  await page.goto(process.env.LIFEOS_WORKBENCH_URL||'http://127.0.0.1:43127/');
  const nav=page.getByRole('navigation',{name:'已启用应用'});
  const retry=page.getByRole('button',{name:'重试读取应用'});
  await retry.waitFor();
  assert.equal(await hint.count(),0);
  assert.match(await nav.textContent(),/应用列表读取失败/);
  assert.doesNotMatch(await nav.textContent(),/暂无已启用应用/);
  const before=requests;
  mode='retry';
  await retry.click();
  const pending=page.getByRole('button',{name:'重试中…'});
  await pending.waitFor();
  assert.equal(await hint.count(),0);
  assert.equal(await pending.isDisabled(),true);
  assert.equal(await page.getByRole('button',{name:'刷新',exact:true}).isDisabled(),true);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('focus'));
  });
  release();
  await pending.waitFor({state:'detached'});
  assert.equal(requests,before+1);
  assert.match(await nav.textContent(),/暂无已启用应用/);
  await hint.waitFor();
  assert.equal(await hint.getAttribute('href'),'/plugins');
  mode='ready';
  await page.getByRole('button',{name:'刷新',exact:true}).click();
  await nav.getByRole('link',{name:'AI 产品情报'}).waitFor();
  assert.equal(await retry.count(),0);
  assert.equal(await hint.count(),0);
  // Losing eligibility on a status failure must remove the previous app link.
  mode='fail';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await retry.waitFor();
  assert.equal(await nav.getByRole('link',{name:'AI 产品情报'}).count(),0);
  mode='empty';
  await hint.waitFor(); // the next scheduled poll recovers without user input
  await page.reload();
  await hint.waitFor();
  assert.ok(await hint.evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
  await page.goto(new URL('/?page=settings',page.url()).href);
  await page.locator('.app-nav-empty',{hasText:'暂无已启用应用'}).waitFor({state:'attached'});
  assert.equal(await hint.count(),0);
  await page.goto(new URL('/',page.url()).href);
  await hint.waitFor();
  await page.unroute('**/api/plugins');
  await hint.click();
  await page.waitForURL('**/plugins');
  const tabs = page.getByRole('group', {name:'插件管理分类'});
  await tabs.waitFor();
  assert.deepEqual(await tabs.getByRole('button').allTextContents(), ['已安装','插件目录','可用更新']);
  assert.equal(writes,0);
  console.log(width,'failed, pending, empty, enabled, settings and plugin navigation passed; zero writes');
  await page.close();
 }
}finally{await browser.close()}
