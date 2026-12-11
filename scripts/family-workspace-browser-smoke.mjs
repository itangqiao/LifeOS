// Core registers the native family workspace before invoking this real HTTP test.
// Only run against an isolated temporary plugin store and fictional package.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:3000',id='family.graph',root=process.env.LIFEOS_PLUGIN_HOME;
assert.ok(root&&process.argv[2]&&process.env.LIFEOS_DATA_DIR,'isolated store required');
assert.equal(root,join(process.env.LIFEOS_DATA_DIR,'plugin-store'));
const manager=new FilesystemSupervisor(root),pkg=await readFile(process.argv[2]);
const tmp=await mkdtemp(join(tmpdir(),'family-workspace-'));
const browser=await chromium.launch({headless:true});
async function enable(){await manager.setEnabled(id,true,(await manager.status()).token);}
async function disable(){await manager.setEnabled(id,false,(await manager.status()).token);}
async function keep(){const p=await manager.plan(id);await manager.uninstall(id,{token:p.token,data:'keep'});}
const scope=p=>p.getByRole('region',{name:'家族辈分谱工作区'});
const snap=async p=>{const res=await p.request.get(base+'/api/family-archive');assert.equal(res.status(),200);return res.json();};
async function open(p){await p.goto(base+'/apps/'+id);const w=scope(p);if(!await w.isVisible()){const tab=p.getByRole('button',{name:'家族辈分谱',exact:true});await tab.waitFor();await tab.click();}await w.waitFor();return w;}
async function edit(w,name){await w.getByRole('button',{name:'修改资料',exact:true}).click();const editor=w.getByRole('region',{name:'家谱编辑'});await editor.getByLabel('姓名',{exact:true}).fill(name);await editor.getByRole('button',{name:'预检修改'}).click();await w.getByRole('button',{name:'确认保存',exact:true}).waitFor();}
async function save(w){await w.getByRole('button',{name:'确认保存',exact:true}).click();await w.getByText('已保存，档案已重新读取。',{exact:true}).waitFor();}
let installed=false;
try{
 await manager.install(pkg);installed=true;await enable();
 const page=await browser.newPage({viewport:{width:1280,height:900},acceptDownloads:true}),other=await browser.newPage();
 let w=await open(page);await w.getByRole('button',{name:'新建我的家谱'}).waitFor();
 assert.equal((await snap(page)).family,null);
 await w.getByRole('button',{name:'新建我的家谱'}).click();await w.locator('[data-person="ego"]').waitFor();
 await edit(w,'虚构本人');await save(w);
 await w.getByRole('button',{name:'添加亲属',exact:true}).click();
 let editor=w.getByRole('region',{name:'家谱编辑'});await editor.getByLabel('姓名',{exact:true}).fill('虚构父亲');await editor.getByLabel('性别',{exact:true}).selectOption('male');await editor.getByLabel('亲属关系',{exact:true}).selectOption('parent');await editor.getByLabel('亲子类型',{exact:true}).selectOption('biological');await editor.getByRole('button',{name:'预检修改'}).click();
 await w.getByText(/成员 1 → 2；关系 0 → 1/).waitFor();await save(w);
 const before=await snap(page);assert.equal(before.family.people.length,2);assert.equal(before.family.links.length,1);assert.equal(before.family.links[0].to,'ego');
 await w.locator('[data-person]').filter({hasText:'虚构父亲'}).waitFor();await w.getByRole('button',{name:'查看双向称谓'}).click();await w.getByText(/A → B · 虚构父亲/).waitFor();
 await w.getByRole('button',{name:'切换为此人视角'}).click();assert.equal(await w.getByLabel('当前视角').inputValue(),before.family.links[0].from);await w.getByRole('button',{name:'回到我的视角'}).click();
 for(const width of [390,320]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await page.reload();w=await open(page);await w.locator('[data-person="ego"]').waitFor();assert.equal((await snap(page)).version,before.version);
 const ow=await open(other);await ow.locator('[data-person="ego"]').waitFor();await edit(ow,'虚构冲突修改');
 await edit(w,'虚构更新本人');await save(w);
 await ow.getByRole('button',{name:'确认保存',exact:true}).click();await ow.getByRole('alert').filter({hasText:'档案版本冲突'}).waitFor();await ow.locator('[data-person="ego"]').filter({hasText:'虚构更新本人'}).waitFor();assert.equal(await ow.getByRole('button',{name:'确认保存',exact:true}).count(),0);
 const password='fictional-test-passphrase-2026',backup=join(tmp,'encrypted.json');
 await w.getByLabel('备份口令').fill(password);const download=page.waitForEvent('download');await w.getByRole('button',{name:'下载加密备份'}).click();await (await download).saveAs(backup);
 await w.getByText(/加密备份已生成/).waitFor();
 await edit(w,'虚构恢复前');await save(w);
 await w.getByLabel('恢复文件').setInputFiles(backup);await w.getByLabel('备份口令').fill(password);await w.getByRole('button',{name:'预检恢复'}).click();await w.getByRole('button',{name:'确认覆盖恢复'}).waitFor();await w.getByRole('button',{name:'确认覆盖恢复'}).click();await w.getByText('加密档案已恢复并重新读取。',{exact:true}).waitFor();
 const restored=await snap(page);assert.equal(restored.family.people.find(p=>p.id==='ego').name,'虚构更新本人');assert.equal(restored.family.people.length,2);
 await disable();await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor({timeout:15000});assert.equal(await scope(page).count(),0);assert.equal((await page.request.get(base+'/api/family-archive')).status(),403);
 await keep();installed=false;await manager.install(pkg);installed=true;await enable();w=await open(page);await w.locator('[data-person="ego"]').filter({hasText:'虚构更新本人'}).waitFor();assert.notEqual((await snap(page)).version,restored.version);
 console.log('Family native workspace: real initialize, relative edit, two-tab conflict, encrypted download/restore, mobile, disable and keep/reinstall passed.');
}finally{await browser.close();if(installed){const s=await manager.status();if(s.statuses.some(x=>x.manifest.id===id&&x.desiredEnabled))await disable();await keep();}await rm(tmp,{recursive:true,force:true});}
