import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,readdir,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {decodeFamily} from './src/archive.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const dir=await mkdtemp(join(tmpdir(),'family-local-'));
const children=[];
async function start(args){
 const child=spawn(process.execPath,['--experimental-strip-types','plugins/family-graph/prototype.mjs',...args],{stdio:['ignore','pipe','inherit']});children.push(child);
 return new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('local editor timeout')),10000);child.stdout.on('data',chunk=>{out+=chunk;const m=out.match(/FAMILY_PROTOTYPE_URL=(http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1]);}});child.once('exit',()=>{clearTimeout(timer);reject(Error('local editor exited'));});});
}
let browser;
try{
 const url=await start(['--local-new','--save-dir',dir]);
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.goto(url);await page.locator('.pedigree-card').first().waitFor();await page.getByRole('button',{name:'家谱图谱',exact:true}).click();await page.locator('.node').first().waitFor();assert.equal(await page.locator('.node').count(),1);
 await page.getByRole('button',{name:'成员目录',exact:true}).click();
 assert.equal(await page.locator('#directory-list button').count(),1);
 await page.locator('#directory-edit').click();
 await page.locator('#name').fill('虚构本机成员');await page.locator('#preview').click();await page.locator('#apply:enabled').waitFor();await page.locator('#apply').click();
 await page.getByText('已修改，尚未保存',{exact:true}).waitFor();
 await page.locator('#save').click();await page.getByText('已保存新版本',{exact:true}).waitFor();
 const [file]=await readdir(dir);assert.match(file,/^family-[0-9a-f-]+\.json$/);
 const path=join(dir,file),bytes=await readFile(path);
 assert.equal(decodeFamily(bytes).people[0].name,'虚构本机成员');assert.equal((await stat(path)).mode&0o777,0o600);
 await page.locator('#name').fill('虚构新版本');await page.locator('#preview').click();await page.locator('#apply:enabled').waitFor();await page.locator('#apply').click();await page.getByText('已修改，尚未保存',{exact:true}).waitFor();
 await page.locator('#save').click();await page.getByText('已保存新版本',{exact:true}).waitFor();
 assert.equal((await readdir(dir)).length,2);assert.deepEqual(await readFile(path),bytes);
 const token=await page.locator('meta[name=family-token]').getAttribute('content');
 assert.equal((await page.request.post(url+'/api',{headers:{origin:url,'x-family-token':token,'content-type':'application/json'},data:{op:'save',revision:'stale'}})).status(),409);
 assert.equal((await readdir(dir)).length,2);await page.close();
 const restored=await start(['--local-archive',path,'--save-dir',dir]);const next=await browser.newPage();await next.goto(restored);await next.locator('.pedigree-card').first().waitFor();assert.match(await next.locator('.pedigree-card').first().innerText(),/虚构本机成员/);await next.getByRole('button',{name:'家谱图谱',exact:true}).click();await next.locator('.node').first().waitFor();assert.equal(await next.locator('.node').first().getAttribute('aria-label'),'虚构本机成员');assert.equal(await next.locator('#save').isDisabled(),true);await next.getByRole('button',{name:'成员目录',exact:true}).click();await next.locator('#directory-search').fill('虚构本机成员');assert.equal(await next.locator('#directory-name').innerText(),'虚构本机成员');
 console.log('Local family editor: empty start, real browser edit, private save, immutable versions and reopen passed.');
}finally{await browser?.close();for(const child of children)if(child.exitCode===null){child.kill();await once(child,'exit');}await rm(dir,{recursive:true,force:true});}
