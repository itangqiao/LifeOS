// Core registers the native family workspace before invoking this real HTTP test.
// Only run against an isolated temporary plugin store and fictional package.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {parseShellPort} from '../src/supervisor/shell-port.mjs';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {encryptBackup} from '../plugins/family-graph/src/encrypted-backup.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:'+parseShellPort(process.env.LIFEOS_SHELL_PORT),id='family.graph',root=process.env.LIFEOS_PLUGIN_HOME;
assert.ok(root&&process.argv[2]&&process.env.LIFEOS_DATA_DIR,'isolated store required');
assert.equal(root,join(process.env.LIFEOS_DATA_DIR,'plugin-store'));
const manager=new FilesystemSupervisor(root,undefined,undefined,500),pkg=await readFile(process.argv[2]);
const tmp=await mkdtemp(join(tmpdir(),'family-workspace-'));
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function enable(){await manager.setEnabled(id,true,(await manager.status()).token);}
async function disable(){await manager.setEnabled(id,false,(await manager.status()).token);}
async function keep(){const p=await manager.plan(id);await manager.uninstall(id,{token:p.token,data:'keep'});}
const scope=p=>p.getByRole('region',{name:'家族辈分谱工作区'});
const snap=async p=>{const res=await p.request.get(base+'/api/family-archive');assert.equal(res.status(),200);return res.json();};
async function open(p){await p.goto(base+'/apps/'+id);await p.getByRole('radio',{name:'浅色主题'}).check();await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');const w=scope(p);if(!await w.isVisible()){const tab=p.getByRole('button',{name:'家族辈分谱',exact:true});await tab.waitFor();await tab.click();}await w.waitFor();return w;}
async function edit(w,name,note=''){await w.getByRole('button',{name:'修改资料',exact:true}).click();const editor=w.getByRole('region',{name:'家谱编辑'});await editor.getByLabel('姓名',{exact:true}).fill(name);if(note)await editor.getByLabel('成员备注',{exact:true}).fill(note);await editor.getByRole('button',{name:'预检修改'}).click();await w.getByRole('button',{name:'确认保存',exact:true}).waitFor();}
async function save(w){await w.getByRole('button',{name:'确认保存',exact:true}).click();await w.getByText('已保存，档案已重新读取。',{exact:true}).waitFor();}
const visual=process.env.LIFEOS_VISUAL_DIR;
async function capture(p,name){if(visual){await mkdir(visual,{recursive:true});await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:join(visual,name+'.png'),fullPage:true,animations:'disabled'});}}
let installed=false;
try{
 await manager.install(pkg);installed=true;await enable();
 const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light',acceptDownloads:true}),other=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 let w=await open(page);await w.getByRole('button',{name:'新建我的家谱'}).waitFor();await capture(page,'family-native-empty-1440-light');
 assert.equal(await w.getByRole('button',{name:'四川泸州',exact:true}).getAttribute('aria-pressed'),'true');
 const dictionary=w.locator('details[aria-label="泸州默认称谓词库"]');await dictionary.locator('summary').click();await dictionary.getByRole('table').waitFor();assert.equal(await dictionary.locator('tbody tr').count(),159);await dictionary.locator('summary').click();
 await w.getByRole('button',{name:'标准称谓',exact:true}).click();
 const calculator=w.getByRole('region',{name:'称谓计算器'});await calculator.getByRole('button',{name:'男',exact:true}).click();await calculator.getByRole('button',{name:'爸爸',exact:true}).click();await calculator.getByRole('button',{name:'爸爸',exact:true}).click();await calculator.locator('strong').filter({hasText:/^爷爷$/}).waitFor();await calculator.locator('b').filter({hasText:/^孙子$/}).waitFor();await calculator.getByRole('button',{name:'退一步',exact:true}).click();await calculator.getByText('爸爸',{exact:true}).last().waitFor();await calculator.getByRole('button',{name:'清空计算',exact:true}).click();
 const preset=calculator.locator('details[aria-label="多级亲属关系预置目录"]');await preset.getByLabel('搜索预置关系').fill('妈妈的姐姐的儿子');await preset.getByRole('button',{name:'选择关系：妈妈的姐姐的儿子',exact:true}).click();await calculator.locator('strong').filter({hasText:/表哥.*表弟/}).waitFor();await calculator.locator('b').filter({hasText:/表哥.*表弟/}).waitFor();await preset.getByLabel('搜索预置关系').fill('爸爸的弟弟的兄弟的儿子');await preset.getByRole('button',{name:'选择关系：爸爸的弟弟的兄弟的儿子',exact:true}).click();await calculator.getByRole('status').filter({hasText:/未指定长幼/}).waitFor();await calculator.getByRole('button',{name:'清空计算',exact:true}).click();await preset.getByLabel('搜索预置关系').fill('');
 assert.equal((await snap(page)).family,null);
 await w.getByRole('button',{name:'新建我的家谱'}).click();await w.locator('[data-person="ego"]').filter({hasText:'小明'}).waitFor();assert.equal((await snap(page)).family.people[0].name,'小明');
 await edit(w,'虚构本人','住在泸州，教师');await save(w);await w.getByText('住在泸州，教师',{exact:true}).waitFor();await w.getByLabel('搜索成员').fill('教师');await w.locator('[data-person="ego"]').waitFor();await w.getByLabel('搜索成员').fill('');
 await w.getByRole('button',{name:'设置与备份',exact:true}).click();await w.getByRole('button',{name:'修改家谱名称',exact:true}).click();let nameEditor=w.getByRole('region',{name:'家谱编辑'});await nameEditor.getByLabel('家谱名称').fill('虚构张氏家谱');await nameEditor.getByRole('button',{name:'预检修改'}).click();await save(w);await w.getByRole('heading',{name:'虚构张氏家谱',exact:true}).waitFor();await capture(page,'family-metadata-name-note');await w.getByRole('button',{name:'设置与备份',exact:true}).click();
 const add=w.getByRole('button',{name:'添加亲属',exact:true});
 await add.click();
 const modal=w.getByRole('dialog',{name:'编辑家谱',exact:true});
 await modal.waitFor();
 await modal.getByRole('button',{name:'姐姐',exact:true}).click();
 await page.evaluate(()=>document.fonts.ready);
 const box=await modal.boundingBox(), viewport=page.viewportSize();
 assert.ok(box && Math.abs(box.x+box.width/2-viewport.width/2)<=1 && Math.abs(box.y+box.height/2-viewport.height/2)<=1,'family editor should be centered in the viewport');
 await page.keyboard.press('Escape');
 await modal.waitFor({state:'detached'});
 assert.ok(await add.evaluate(el=>document.activeElement===el),'closing the editor should return focus to Add');
 await add.click();
 let editor=w.getByRole('region',{name:'家谱编辑'});await editor.getByRole('button',{name:'爸爸',exact:true}).click();assert.equal(await editor.getByLabel('性别',{exact:true}).inputValue(),'male');assert.equal(await editor.getByLabel('亲属关系',{exact:true}).inputValue(),'parent');await editor.getByLabel('姓名',{exact:true}).fill('虚构父亲');await editor.getByLabel('性别',{exact:true}).selectOption('male');await editor.getByLabel('亲属关系',{exact:true}).selectOption('parent');await editor.getByLabel('亲子类型',{exact:true}).selectOption('biological');await editor.getByRole('button',{name:'预检修改'}).click();
 await w.getByText(/成员 1 → 2；关系 0 → 1/).waitFor();await save(w);
 const before=await snap(page);assert.equal(before.family.people.length,2);assert.equal(before.family.links.length,1);assert.equal(before.family.links[0].to,'ego');
 await w.locator('[data-person]').filter({hasText:'虚构父亲'}).click();await w.getByRole('button',{name:'关闭成员详情'}).waitFor();await w.getByText(/A → B · 虚构父亲/).waitFor();await page.keyboard.press('Escape');assert.equal(await w.getByRole('button',{name:'关闭成员详情'}).count(),0);await w.getByRole('button',{name:'查看双向称谓'}).click();await w.getByRole('button',{name:'查看双向称谓'}).click();await w.getByText(/A → B · 虚构父亲/).waitFor();
 await w.getByRole('button',{name:'四川泸州',exact:true}).click();assert.equal(await w.getByRole('button',{name:'四川泸州',exact:true}).getAttribute('aria-pressed'),'true');await w.locator('[data-person]').filter({hasText:'虚构父亲'}).getByText(/老汉儿/).first().waitFor();
 await w.getByRole('button',{name:'重庆永川',exact:true}).click();await w.locator('[data-person]').filter({hasText:'虚构父亲'}).getByText(/历史记载/).waitFor();
 await w.getByRole('button',{name:'地区对照',exact:true}).click();await w.getByLabel('地区 A').waitFor();await w.getByLabel('地区 B').waitFor();await w.getByRole('button',{name:'标准称谓',exact:true}).click();
 await w.getByRole('button',{name:'切换为此人视角'}).click();assert.equal(await w.getByLabel('当前视角').inputValue(),before.family.links[0].from);await w.getByRole('button',{name:'回到我的视角'}).click();
 // Single representative pedigree screenshot is captured below.
 for(const width of [1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await capture(page,'family-native-pedigree-'+width);}
 await page.setViewportSize({width:1440,height:900});
 await page.reload();w=await open(page);await w.locator('[data-person="ego"]').waitFor();assert.equal((await snap(page)).version,before.version);
 const ow=await open(other);await ow.locator('[data-person="ego"]').waitFor();await edit(ow,'虚构冲突修改');
 await edit(w,'虚构更新本人');await save(w);
 await ow.getByRole('button',{name:'确认保存',exact:true}).click();await ow.getByRole('alert').filter({hasText:'档案版本冲突'}).waitFor();await ow.locator('[data-person="ego"]').filter({hasText:'虚构更新本人'}).waitFor();assert.equal(await ow.getByRole('button',{name:'确认保存',exact:true}).count(),0);
 const password='fictional-test-passphrase-2026',backup=join(tmp,'encrypted.json');
 await w.getByRole('button',{name:'设置与备份',exact:true}).click();await w.getByLabel('备份口令').fill(password);const download=page.waitForEvent('download');await w.getByRole('button',{name:'下载加密备份'}).click();await (await download).saveAs(backup);
 await w.getByText(/加密备份已生成/).waitFor();
 await edit(w,'虚构恢复前');await save(w);
 await w.getByLabel('恢复文件').setInputFiles(backup);await w.getByLabel('备份口令').fill(password);await w.getByRole('button',{name:'预检恢复'}).click();await w.getByRole('button',{name:'确认覆盖恢复'}).waitFor();await w.getByRole('button',{name:'确认覆盖恢复'}).click();await w.getByText('加密档案已恢复并重新读取。',{exact:true}).waitFor();
 const restored=await snap(page);assert.equal(restored.family.people.find(p=>p.id==='ego').name,'虚构更新本人');assert.equal(restored.family.people.length,2);
 await other.close();
 // A separate process changed state, so verify by explicit reopening, not polling.
 await disable();await page.reload();await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor({timeout:15000});assert.equal(await scope(page).count(),0);assert.equal((await page.request.get(base+'/api/family-archive')).status(),403);
 await keep();installed=false;await manager.install(pkg);installed=true;await enable();w=await open(page);await w.locator('[data-person="ego"]').filter({hasText:'虚构更新本人'}).waitFor();assert.notEqual((await snap(page)).version,restored.version);
 // Purge only the explicitly isolated fictional store, through the real management UI.
 const manage=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});await manage.goto(base+'/plugins');await manage.getByRole('radio',{name:'浅色主题'}).check();
 const row=manage.getByRole('row').filter({hasText:id});await row.getByRole('button',{name:'停用',exact:true}).click();await row.getByText('已停用',{exact:true}).waitFor();
 await row.getByRole('button',{name:'卸载',exact:true}).click();await manage.getByRole('button',{name:'下一步',exact:true}).click();
 await manage.getByRole('radio',{name:'彻底删除受影响插件的专属业务文件'}).check();
 const purge=manage.getByRole('button',{name:'确认卸载并删除数据',exact:true});assert.ok(await purge.isDisabled());
 await manage.getByLabel('输入插件 ID '+id+' 以二次确认删除').fill(id);const purgeReceipt=manage.waitForResponse(r=>r.url()===base+'/api/plugins?action=uninstall'&&r.request().method()==='POST');
 await purge.click();const purgeResponse=await purgeReceipt;assert.equal(purgeResponse.status(),200);
 const removal=await purgeResponse.json();assert.ok(removal.purged.includes(id));
 await row.waitFor({state:'detached'});installed=false;
 // Hand off from browser mutation and its state reconciliation to the CLI.
 await manage.locator('button[aria-label="刷新列表"]:enabled').waitFor();
 await manage.close();
 await manager.install(pkg);installed=true;await enable();w=await open(page);await w.getByRole('button',{name:'新建我的家谱'}).waitFor();assert.equal((await snap(page)).family,null);
 // A separate, explicitly fictional full pedigree on the isolated test store.
 // Use the production encrypted restore flow, not a mock or direct file write.
 const fixture={focus:'ego',people:[
  ['ego','虚构本人','male',1995],['father','虚构父亲','male',1968],['mother','虚构母亲','female',1970],
  ['pgf','虚构祖父','male',1940],['pgm','虚构祖母','female',1943],
  ['mgf','虚构外祖父','male',1945],['mgm','虚构外祖母','female',1947],
  ['uncle','虚构伯父','male',1965],['aunt','虚构伯母','female',1967],
  ['wife','虚构配偶','female',1996],['wfather','虚构岳父','male',1969],['wmother','虚构岳母','female',1971],
  ['child','虚构孩子','female',2020]
 ].map(([id,name,sex,birthYear])=>({id,name,sex,birthYear})),links:[
  ...[['father','ego'],['mother','ego'],['pgf','father'],['pgm','father'],['mgf','mother'],['mgm','mother'],['pgf','uncle'],['pgm','uncle'],['wfather','wife'],['wmother','wife'],['ego','child'],['wife','child']].map(([from,to])=>({from,to,kind:'parent',parentType:'biological'})),
  ...[['father','mother'],['pgf','pgm'],['mgf','mgm'],['uncle','aunt'],['ego','wife'],['wfather','wmother']].map(([from,to])=>({from,to,kind:'spouse'}))
 ]};
 const empty=await snap(page),fixtureBackup=encryptBackup(fixture,Buffer.from(password)).toString('base64');
 const seed={version:empty.version,installationRevision:empty.installationRevision,backup:fixtureBackup,passphrase:password};
 const preview=await page.request.post(base+'/api/family-archive',{headers:{origin:base},data:{action:'restore-preview',...seed}});assert.equal(preview.status(),200);
 const plan=await preview.json();assert.equal(plan.counts.people,13);
 const commit=await page.request.post(base+'/api/family-archive',{headers:{origin:base},data:{action:'restore',...seed,candidateDigest:plan.candidateDigest,confirm:plan.candidateDigest}});assert.equal(commit.status(),200);
 w=await open(page);await w.locator('[data-person="wife"]').waitFor();
 const chart=w.getByLabel('家族辈分表');
 assert.equal(await chart.locator('tbody tr').count(),4);
 for(const side of ['pat','core','mat','inlaw'])assert.ok(await chart.locator('td[data-side="'+side+'"] [data-person]').count()>0,'missing '+side+' group');
 assert.ok(await chart.locator('[data-person="ego"]').locator('..').locator('[data-person="wife"]').count(),'recorded spouses must be paired');
 await page.setViewportSize({width:1440,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.setViewportSize({width:1440,height:900});
 await page.getByRole('radio',{name:'浅色主题'}).check();await capture(page,'family-reference-full-1440-light');
 await w.getByRole('button',{name:'设置同辈字辈',exact:true}).click();let wordEditor=w.getByRole('region',{name:'家谱编辑'});await wordEditor.getByLabel('字辈').fill('明');await wordEditor.getByRole('button',{name:'预检修改'}).click();await save(w);await w.getByText('明字辈',{exact:true}).waitFor();await capture(page,'family-metadata-name-generation-note');
 const graphBaseline=(await snap(page)).version;
 await w.getByRole('button',{name:'3D 关系图',exact:true}).click();const three=w.getByRole('group',{name:'三维家族关系图'});await three.locator('canvas').waitFor();await page.waitForFunction(()=>document.querySelector('[aria-label="三维家族关系图"]')?.getAttribute('data-ready')==='true');assert.equal(await three.locator('button.n3').count(),13);await page.waitForFunction(()=>document.querySelector('[aria-label="三维家族关系图"]')?.getAttribute('data-settled')==='true');await capture(page,'family-upstream-3d-1440-light');
 // The light 3D fixture above remains the visual baseline.
 const initialCamera=await three.getAttribute('data-camera');await three.scrollIntoViewIfNeeded();const b=await three.boundingBox();assert.ok(b);await page.mouse.move(b.x+b.width*.5,b.y+b.height*.6);await page.mouse.down();await page.mouse.move(b.x+b.width*.5+100,b.y+b.height*.6+25,{steps:8});await page.mouse.up();await page.waitForFunction(old=>document.querySelector('[aria-label="三维家族关系图"]')?.getAttribute('data-camera')!==old,initialCamera);await three.getByRole('button',{name:'回到正面'}).click();await page.waitForFunction(()=>document.querySelector('[aria-label="三维家族关系图"]')?.getAttribute('data-camera')?.startsWith('0.000,1.020,'));const beforeZoom=await three.getAttribute('data-camera');await page.mouse.move(b.x+b.width*.5,b.y+b.height*.6);await page.mouse.wheel(0,-160);await page.waitForFunction(old=>document.querySelector('[aria-label="三维家族关系图"]')?.getAttribute('data-camera')!==old,beforeZoom);await three.getByRole('button',{name:'自动旋转'}).click();await three.getByRole('button',{name:'停止旋转'}).waitFor();await three.getByRole('button',{name:'停止旋转'}).click();await three.getByRole('button',{name:'回到正面'}).click();await three.locator('button[data-id="father"]').press('Enter');await w.getByRole('button',{name:'关闭成员详情'}).waitFor();assert.ok(await w.getByRole('button',{name:'关闭成员详情'}).evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),'3D stage must not cover the member drawer');await capture(page,'family-upstream-3d-member-detail');await page.keyboard.press('Escape');await three.locator('button[data-id="ego"]').press('Enter');await w.getByRole('button',{name:'关闭成员详情'}).waitFor();await page.keyboard.press('Escape');await three.getByRole('button',{name:'回到正面'}).click();await w.getByRole('button',{name:'切换二维关系图'}).click();assert.equal(await w.locator('canvas').count(),0);await w.getByRole('button',{name:'3D 关系图',exact:true}).click();await three.locator('canvas').waitFor();assert.equal(await w.locator('canvas').count(),1);await w.getByRole('button',{name:'辈分表',exact:true}).click();assert.equal(await w.locator('canvas').count(),0);assert.equal((await snap(page)).version,graphBaseline,'3D must not mutate archive');
 const unavailable=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});await unavailable.addInitScript(()=>{const orig=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return String(type).startsWith('webgl')||type==='experimental-webgl'?null:orig.call(this,type,...args);};});const uw=await open(unavailable);await uw.getByRole('button',{name:'3D 关系图',exact:true}).click();await uw.getByText(/WebGL 不可用/).waitFor();await uw.getByRole('button',{name:'切换二维关系图'}).click();await uw.getByRole('group',{name:'家族关系连线图'}).waitFor();await unavailable.close();
 const regionBaseline=(await snap(page)).version;await w.getByLabel('当前视角').selectOption('father');await w.getByText('明字辈',{exact:true}).waitFor();await w.getByLabel('当前视角').selectOption('ego');
 await w.getByRole('button',{name:'四川泸州',exact:true}).click();await capture(page,'family-reference-luzhou-1440-light');
 await w.getByRole('button',{name:'重庆永川',exact:true}).click();await capture(page,'family-reference-yongchuan-1440-light');
 await w.locator('[data-person="father"]').click();await w.getByRole('button',{name:'关闭成员详情'}).waitFor();await capture(page,'family-interactive-detail-1440-light');await page.keyboard.press('Escape');
 const calc=w.getByRole('region',{name:'称谓计算器'});await calc.getByRole('button',{name:'男',exact:true}).click();await calc.getByRole('button',{name:'爸爸',exact:true}).click();await calc.getByText(/^地区候选：.*历史记载/).waitFor();await calc.scrollIntoViewIfNeeded();await capture(page,'family-interactive-calculator-1440-light');
 // Same cards must keep region attribution and follow the active perspective.
 async function checkRegionalCards(fatherView, reversed=false){
  const expected=fatherView
   ? {pgf:['老汉儿（资料候选） / 爸爸（地方候选）','爹（历史记载）'],pgm:['妈妈（地方候选）','妈（历史记载）']}
   : {pgf:['爷（地方候选） / 爷爷（地方候选）','公（历史记载）'],pgm:['婆（地方候选） / 奶奶（地方候选）','婆婆（历史记载）']};
  for(const [person,[luzhou,yongchuan]] of Object.entries(expected)){
   const card=w.locator('[data-person="'+person+'"]');
   const labels=await card.locator('small').filter({hasText:/^(四川泸州|重庆永川)：/}).allTextContents();
   const pair=['四川泸州：'+luzhou,'重庆永川：'+yongchuan];
   assert.deepEqual(labels,reversed?pair.reverse():pair,person+' regional labels');
  }
 }
 const compareRegions=async()=>{
  await w.getByRole('button',{name:'地区对照',exact:true}).click();
  await w.getByLabel('地区 A').selectOption('luzhou');
  await w.getByLabel('地区 B').selectOption('yongchuan');
  await checkRegionalCards(false);
 };
 for(const width of [1440]){
  await page.setViewportSize({width,height:900});
  await compareRegions();
  await w.getByLabel('地区 A').selectOption('yongchuan');
  await w.getByLabel('地区 B').selectOption('luzhou');
  await checkRegionalCards(false,true);
  await w.getByLabel('当前视角').selectOption('father');
  await checkRegionalCards(true,true);
  await w.getByRole('button',{name:'回到我的视角'}).click();
  await checkRegionalCards(false,true);
 }
 await page.setViewportSize({width:1440,height:900});
 assert.equal((await snap(page)).version,regionBaseline,'perspective and region tabs must not write family data');
 await w.getByRole('button',{name:'标准称谓',exact:true}).click();await w.getByRole('button',{name:'添加亲属',exact:true}).click();const siblingEditor=w.getByRole('region',{name:'家谱编辑'});await siblingEditor.getByRole('button',{name:'姐姐',exact:true}).click();await siblingEditor.getByLabel('姓名',{exact:true}).fill('虚构姐姐');await siblingEditor.getByLabel('出生年份',{exact:true}).fill('1990');assert.ok(await siblingEditor.getByRole('button',{name:'预检修改'}).isDisabled());await siblingEditor.getByLabel('虚构父亲',{exact:true}).check();await siblingEditor.getByLabel('虚构母亲',{exact:true}).check();await siblingEditor.getByLabel('亲子类型',{exact:true}).selectOption('biological');await capture(page,'family-interactive-sibling-dialog');await siblingEditor.getByRole('button',{name:'预检修改'}).click();await w.getByText(/成员 13 → 14；关系 18 → 20/).waitFor();await save(w);const siblings=await snap(page),newSibling=siblings.family.people.find(p=>p.name==='虚构姐姐');assert.ok(newSibling);assert.deepEqual(siblings.family.links.filter(l=>l.to===newSibling.id).map(l=>l.from).sort(),['father','mother']);await w.locator('[data-person]').filter({hasText:'虚构姐姐'}).waitFor();
 // Reopen the existing sibling save rather than creating a second archive mutation.
 for(const width of [1440]){
  await page.setViewportSize({width,height:900});
  w=await open(page);
  await w.locator('[data-person]').filter({hasText:'虚构姐姐'}).waitFor();
  await compareRegions();
  assert.deepEqual((await snap(page)).family,siblings.family);
 }
 await page.setViewportSize({width:1440,height:900});
 await disable();const fixturePlan=await manager.plan(id);await manager.uninstall(id,{token:fixturePlan.token,data:'purge',confirmPurge:id});installed=false;
 console.log('Family reference visual fixture: four generations, four sides, spouse pair, desktop light and regional tabs passed.');
 console.log('Family native workspace: real initialize, relative edit, two-tab conflict, encrypted download/restore, desktop evidence, disable, keep/reinstall and explicit UI purge passed.');
}finally{await browser.close();if(installed){const s=await manager.status();if(s.statuses.some(x=>x.manifest.id===id&&x.desiredEnabled))await disable();await keep();}await rm(tmp,{recursive:true,force:true});}
