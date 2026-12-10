import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile,writeFile,access } from 'node:fs/promises';
const require=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'));
const {chromium}=require('playwright');
let received=0;
const probe=createServer((req,res)=>{if(req.url==='/blocked-plugin-resource.png')received++;res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64'));});
probe.listen(3002,'127.0.0.1');await once(probe,'listening');
let browser;
try{
 // Positive control: the actual destination is reachable and its counter works.
 const control=await fetch('http://127.0.0.1:3002/blocked-plugin-resource.png');
 assert.equal(control.status,200);await control.arrayBuffer();assert.equal(received,1);received=0;
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900}});

 await page.goto('http://127.0.0.1:3000/plugins');
 await page.getByText('页面服务就绪',{exact:true}).waitFor();
 await page.getByRole('button',{name:'检测服务',exact:true}).click();
 await page.getByText('暂无已安装插件，请先选择安装包。').waitFor();
 async function install(){
  await page.locator('input[type=file]').setInputFiles(process.argv[2]);
  await page.getByRole('button',{name:'检查安装包',exact:true}).click();
  await page.getByRole('button',{name:'确认安装文件',exact:true}).click();
 }
 await install();
 const row=page.getByRole('row').filter({hasText:'ci.web'});
 await row.getByText('已停用',{exact:true}).waitFor();
 const owner=createHash('sha256').update('ci.web').digest('hex');
 const note=join(process.env.LIFEOS_PLUGIN_HOME,'business',owner,'notes','fixture.txt');
 await writeFile(note,'retained through reinstall');
 await row.getByRole('button',{name:'启用',exact:true}).click();
 await row.getByText('已启用',{exact:true}).waitFor();
 await row.getByRole('button',{name:'打开预览',exact:true}).click();
 const source=page.locator('.plugin-source');await source.waitFor();
 assert.match(await source.innerText(),/<script>document.body.setAttribute/);
 assert.equal(await page.locator('body').getAttribute('data-executed'),null);
 assert.equal(await source.locator('script').count(),0);
 await page.getByRole('button',{name:'独立页面',exact:true}).click();
 const iframe=page.locator('iframe[title="插件独立页面"]');
 await iframe.waitFor();assert.equal(await iframe.getAttribute('sandbox'),'');
 assert.equal(await iframe.getAttribute('src'),'http://127.0.0.1:3001/view/ci.web');
 const frame=page.frameLocator('iframe[title="插件独立页面"]');
 await frame.getByRole('heading',{name:'LifeOS 插件示例'}).waitFor();
 assert.equal(await frame.locator('body').getAttribute('data-executed'),null);
 const image=frame.locator('img[alt="blocked"]');
 await image.waitFor({state:'attached'});
 await image.evaluate(el=>new Promise((resolve,reject)=>{
   if(el.complete){resolve();return;}
   const timer=setTimeout(()=>reject(Error('image completion timeout')),5000);
   const done=()=>{clearTimeout(timer);resolve();};
   el.addEventListener('load',done,{once:true});el.addEventListener('error',done,{once:true});
 }));
 assert.equal(await image.evaluate(el=>el.naturalWidth),0);
 assert.equal(received,0,'CSP-blocked resource must never reach the destination server');
 assert.equal((await fetch('http://127.0.0.1:3001/view/ci.web')).status,200);
 await row.getByRole('button',{name:'停用',exact:true}).click();
 await row.getByText('已停用',{exact:true}).waitFor();await iframe.waitFor({state:'detached'});assert.equal((await fetch('http://127.0.0.1:3001/view/ci.web')).status,404);
 await row.getByRole('button',{name:'卸载',exact:true}).click();
 await page.getByRole('button',{name:'下一步',exact:true}).click();
 assert.equal(await page.getByRole('radio',{name:'保留业务数据（默认）'}).isChecked(),true);
 await page.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();
 await page.getByText('暂无已安装插件，请先选择安装包。').waitFor();
 assert.equal(await readFile(note,'utf8'),'retained through reinstall');
 await install();
 await row.getByText('已停用',{exact:true}).waitFor();
 assert.equal(await readFile(note,'utf8'),'retained through reinstall');
 await row.getByRole('button',{name:'卸载',exact:true}).click();
 await page.getByRole('button',{name:'下一步',exact:true}).click();
 await page.getByRole('radio',{name:'彻底删除受影响插件的专属业务文件'}).check();
 const purge=page.getByRole('button',{name:'确认卸载并删除数据',exact:true});
 assert.equal(await purge.isDisabled(),true);
 const confirmation=page.getByLabel('输入插件 ID ci.web 以二次确认删除');
 await confirmation.fill('wrong.id');assert.equal(await purge.isDisabled(),true);
 await confirmation.fill('ci.web');await purge.click();
 await page.getByText('暂无已安装插件，请先选择安装包。').waitFor();
 await assert.rejects(access(note),e=>e.code==='ENOENT');
 assert.equal((await fetch('http://127.0.0.1:3001/view/ci.web')).status,404);
 console.log('Chromium plugin interaction, isolated static page, retention, reinstall and purge smoke passed');
}finally{try{if(browser)await browser.close();}finally{probe.closeAllConnections();await new Promise(resolve=>probe.close(resolve));}}
