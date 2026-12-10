import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {once} from 'node:events';
import {FilesystemSupervisor} from '../../src/supervisor/filesystem.ts';
import {createStaticOrigin} from '../../src/supervisor/static-origin.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const manager=new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME);
const server=createStaticOrigin(manager);
server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/view/family.graph';
let browser;
try {
  browser=await chromium.launch({headless:true});
  for(const viewport of [{width:1280,height:900},{width:390,height:844}]) {
    const page=await browser.newPage({viewport});
    const remote=[];
    page.on('request',r=>{if(/^https?:/.test(r.url())&&r.url()!==url)remote.push(r.url());});
    const response=await page.goto(url);
    assert.equal(response.status(),200);
    assert.match(response.headers()['content-security-policy'],/script-src 'none'/);
    await page.getByRole('heading',{name:'亲属关系图谱',exact:true}).waitFor();
    const image=page.getByRole('img',{name:'家谱关系图：详细关系见下方表格'});
    await image.waitFor();
    await page.waitForFunction(()=>document.querySelector('img').naturalWidth>0);
    await page.locator('label[for="zoom-original"]').click();
    assert.equal(await page.locator('#zoom-original').isChecked(),true);
    await page.locator('label[for="zoom-fit"]').click();
    await page.locator('label[for="tab-members"]').click();
    await page.getByRole('heading',{name:'明确关系记录'}).waitFor();
    await page.getByText('示例父亲 · 成员资料',{exact:true}).click();
    await page.getByText('成员 ID：father',{exact:false}).waitFor();
    assert.equal(await page.locator('#panel-map').isVisible(),false);
    await page.getByText('示例外祖父 · 2 位已记录生亲子女 · 年份可排序',{exact:true}).click();
    await page.getByRole('cell',{name:'1 / 2',exact:true}).waitFor();
    await page.locator('label[for="tab-query"]').click();
    await page.getByText('示例父亲 · 双向称谓',{exact:true}).click();
    await page.getByText('当前视角 → 成员：',{exact:false}).first().waitFor();
    await page.getByText('成员 → 当前视角：',{exact:false}).first().waitFor();
    await page.locator('label[for="tab-dialect"]').click();
    await page.getByRole('heading',{name:'泸州 / 合江方言词典'}).waitFor();
    assert.equal(await page.locator('#panel-query').isVisible(),false);
    assert.equal(await page.locator('script').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'page must not overflow horizontally');
    assert.deepEqual(remote,[]);
    await page.close();
  }
  const state=await manager.status();
  await manager.setEnabled('family.graph',false,state.token);
  assert.equal((await fetch(url)).status,404);
  const disabled=await manager.status();
  await manager.setEnabled('family.graph',true,disabled.token);
  assert.equal((await fetch(url)).status,200);
  console.log('Chromium desktop/mobile static origin, graph, rank expansion and activation passed.');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
