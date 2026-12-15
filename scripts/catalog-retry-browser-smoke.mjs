import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEOS_CHROMIUM_PATH});
try{
 for(const fault of [503,403,'stale']){
  const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
  page.setDefaultTimeout(8000);
  let reads=0,writes=0;
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/**',async route=>{
   if(route.request().method()!=='GET'){writes++;return route.abort();}
   if(!route.request().url().endsWith('/api/plugins?builtin=catalog'))return route.continue();
   if(++reads===1){
    if(fault==='stale')return route.fulfill({json:{entries:[{id:'webdeck.bookmarks',token:'different-token',canUpgrade:true}]}});
    return route.fulfill({status:fault,json:{error:'fixture'}});
   }
   await gate;
   return route.continue();
  });
  await page.goto(new URL('/plugins',process.env.LIFEOS_WORKBENCH_URL||'http://127.0.0.1:43127/').href);
  await page.getByRole('button',{name:'插件目录',exact:true}).click();
  const guide=page.getByRole('region',{name:'业务插件安装引导'});
  const retry=guide.getByRole('button',{name:'重新读取目录'});
  const install=guide.getByRole('button',{name:'一键安装网页收藏'});
  const search=page.getByRole('textbox',{name:'搜索插件目录'});
  await retry.waitFor();
  assert.match(await guide.getByRole('alert').innerText(),fault===403?/无权/:fault==='stale'?/不一致/:/读取失败/);
  assert.ok(await install.isDisabled());
  assert.equal(await guide.getByRole('button',{name:'更新网页收藏'}).count(),0);
  await search.fill('demo-filter');
  await page.locator('input[type=file]').first().setInputFiles({name:'demo.lifeos-plugin',mimeType:'application/octet-stream',buffer:Buffer.from('demo')});
  assert.equal(reads,1);
  await retry.click();
  await guide.getByText('正在读取内置目录…').first().waitFor();
  assert.ok(await install.isDisabled());
  assert.equal(await retry.count(),0);
  release();
  await guide.getByText(/^内置版本 /).first().waitFor();
  assert.ok(await install.isEnabled());
  assert.equal(await search.inputValue(),'demo-filter');
  assert.match(await page.locator('input[type=file]').first().inputValue(),/demo.lifeos-plugin$/);
  await page.getByRole('button',{name:'可用更新',exact:true}).click();
  await page.getByText('当前可信内置注册包暂无可执行更新。').waitFor();
  await page.getByRole('button',{name:'已安装',exact:true}).click();
  await page.locator('#installed-plugins').waitFor();
  assert.equal(reads,2);
  assert.equal(writes,0);
  console.log(fault,'manual recovery, retained filter/file, 2 catalog GETs / 0 writes');
  await page.close();
 }
}finally{await browser.close();}
