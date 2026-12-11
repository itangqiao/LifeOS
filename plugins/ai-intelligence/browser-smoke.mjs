import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const [file,tools]=process.argv.slice(2);if(process.env.GITHUB_ACTIONS!=='true'||!file||!tools)throw Error('CI browser fixture only');
const {chromium}=createRequire(resolve(tools,'package.json'))('playwright');
const browser=await chromium.launch({headless:true});
try{
 for(const [width,scheme] of [[1280,'light'],[390,'light'],[320,'dark']]){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:scheme});
  await page.goto(pathToFileURL(resolve(file)).href);
  await page.getByRole('heading',{name:'AI 产品情报',exact:true}).waitFor();
  await page.getByRole('heading',{name:'OpenAI 模型动态',exact:true}).waitFor();
  const timeline=page.getByRole('region',{name:'情报变化时间线'});
  await timeline.getByLabel('ChatGPT',{exact:true}).check();
  assert.equal(await timeline.locator('tr[data-category="chatgpt"]:visible').count(),1);
  await timeline.getByLabel('Codex',{exact:true}).check();
  await timeline.locator('tr.filter-empty[data-category="codex"]:visible').waitFor();
  await timeline.getByLabel('全部',{exact:true}).check();
  await page.locator('.archive-day summary').first().click();
  await page.getByText('本归档日无可列出的候选。',{exact:true}).first().waitFor();
  await page.getByText('暂无已入箱情报。',{exact:true}).waitFor();
  const summary=page.locator('summary').filter({hasText:'查看历史日期索引'});
  await summary.focus();await page.keyboard.press('Enter');
  assert.equal(await summary.evaluate(el=>el.parentElement.open),true);
  await page.getByText('2026-12-11',{exact:true}).first().waitFor();
  await page.locator('summary').filter({hasText:'查看候选与确认状态'}).click();
  await page.getByText(/待人工确认 · 观测时间/).first().waitFor();
  const widths=await page.evaluate(()=>({document:document.documentElement.scrollWidth,viewport:window.innerWidth,executed:document.body.dataset.executed,tableScrollable:[...document.querySelectorAll('.table-scroll')].some(el=>el.scrollWidth>el.clientWidth)}));
  assert.ok(widths.document<=widths.viewport+1,'document overflow at '+width+': '+JSON.stringify(widths));
  assert.equal(widths.executed,undefined);if(width<=390)assert.ok(widths.tableScrollable,'mobile tables must scroll inside their own container');
  console.log(JSON.stringify({width,scheme,documentWidth:widths.document,tableScrollable:widths.tableScrollable,keyboard:'ok'}));
  await page.close();
 }
}finally{await browser.close();}
