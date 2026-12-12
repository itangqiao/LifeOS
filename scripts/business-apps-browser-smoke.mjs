import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
const screenshotDir=process.env.LIFEOS_VISUAL_DIR;
if(screenshotDir)await mkdir(screenshotDir,{recursive:true});
async function capture(page,name){if(screenshotDir)await page.screenshot({path:join(screenshotDir,name+'.png'),fullPage:true,animations:'disabled'});}
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflow at '+page.viewportSize()?.width);}
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:3000', origin='http://127.0.0.1:3001';
const apps=[{id:'ai.intelligence',name:'AI 产品情报',file:process.argv[2],heading:'AI 产品情报'},{id:'network.diagnostics',name:'网络诊断中心',file:process.argv[3],heading:'网络诊断中心'},{id:'family.graph',name:'亲属关系图谱',file:process.argv[4],heading:'亲属关系图谱'}];
assert.ok(apps.every(a=>a.file));
const browser=await chromium.launch({headless:true});
try{
 const manager=await browser.newPage({viewport:{width:1280,height:900}});
 const home=await browser.newPage({viewport:{width:1280,height:900}});
 const other=await browser.newPage({viewport:{width:1280,height:900}});
 await manager.goto(base+'/?page=settings&section=services');await manager.getByText('页面服务就绪',{exact:true}).waitFor();await manager.goto(base+'/plugins');
 await home.goto(base);await other.goto(base+'/plugins');
 const dashboard=home.getByRole('region',{name:'生活仪表盘'});await dashboard.getByRole('region',{name:'时间与日历'}).waitFor();
 // Same-origin, isolated desktop browser context: old snapshot must never overwrite a newer record.
 const shared=await browser.newContext({viewport:{width:1440,height:900}});
 try{
  const a=await shared.newPage(),b=await shared.newPage(),key='lifeos.home.dashboard.v1';
  await Promise.all([a.goto(base),b.goto(base)]);
  const plan=a.getByRole('region',{name:'今日计划'}),note=b.getByRole('textbox',{name:'个人便签'});
  await Promise.all([plan.getByRole('textbox',{name:'新增待办'}).fill('concurrent fixture'),note.waitFor()]);
  assert.equal(await a.evaluate(()=>!!navigator.locks),true);
  await plan.getByRole('button',{name:'添加',exact:true}).click();
  await plan.getByRole('checkbox',{name:'concurrent fixture'}).waitFor();
  const before=await a.evaluate(k=>localStorage.getItem(k),key);
  await note.fill('retained draft');
  await b.getByRole('alert').filter({hasText:'其他标签页'}).waitFor();
  assert.equal(await b.evaluate(k=>localStorage.getItem(k),key),before);
  assert.equal(await note.inputValue(),'retained draft');
  await b.getByRole('checkbox',{name:'concurrent fixture'}).waitFor();
  await b.getByRole('button',{name:'重试保存便签'}).click();
  await b.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).note==='retained draft',key);
  const after=await a.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  assert.equal(after.note,'retained draft');assert.deepEqual(after.tasks,JSON.parse(before).tasks);
  await b.getByText('自动保存',{exact:false}).waitFor();
  await a.reload();await a.getByRole('checkbox',{name:'concurrent fixture'}).waitFor();
  assert.equal(await a.getByRole('textbox',{name:'个人便签'}).inputValue(),'retained draft');
  // Both tabs now have the same snapshot. Contend for the real browser lock.
  const addInput=plan.getByRole('textbox',{name:'新增待办'});
  await addInput.fill('parallel fixture');
  await Promise.all([plan.getByRole('button',{name:'添加',exact:true}).click(),note.fill('parallel draft')]);
  const conflictA=a.getByRole('alert').filter({hasText:'其他标签页'});
  const conflictB=b.getByRole('alert').filter({hasText:'其他标签页'});
  await Promise.race([conflictA.waitFor(),conflictB.waitFor()]);
  const parallel=await a.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  assert.ok(parallel.tasks.some(t=>t.text==='concurrent fixture'));
  const taskWon=parallel.tasks.some(t=>t.text==='parallel fixture'),noteWon=parallel.note==='parallel draft';
  assert.notEqual(taskWon,noteWon,'exactly one writer from the shared snapshot may commit');
  if(taskWon){
   assert.equal(await note.inputValue(),'parallel draft');
   await b.getByText('查看已保存便签',{exact:true}).click();
   await b.getByText('retained draft',{exact:true}).waitFor();
  }else assert.equal(await addInput.inputValue(),'parallel fixture');
  console.log('Home concurrent storage: stale snapshot rejected, real simultaneous lock contention preserves prior records and losing draft.');
 }finally{await shared.close();}
assert.equal(await home.getByRole('region',{name:'业务插件安装引导'}).count(),0);
 await manager.getByRole('button',{name:'插件目录',exact:true}).click();
 const managerGuide=manager.getByRole('region',{name:'业务插件安装引导'});await managerGuide.getByText('生成安装包',{exact:true}).first().click();await managerGuide.getByText('复制生成命令',{exact:true}).first().waitFor();
 const webdeckCard=managerGuide.locator('.recipe-card').filter({hasText:'网页收藏'});await webdeckCard.getByText('LifeOS 原生网页收藏桌面，统一宿主 HTTPS 与 PostgreSQL 17',{exact:true}).waitFor();assert.equal(await webdeckCard.getByText('生成安装包',{exact:true}).count(),0,'WebDeck uses the built-in catalog install/update path');assert.doesNotMatch(await webdeckCard.innerText(),/LIFEOS_WEBDECK_ORIGIN/);await webdeckCard.getByRole('button',{name:'一键安装网页收藏',exact:true}).waitFor();
 const nav=p=>p.getByRole('navigation',{name:'已启用应用'});
 const row=(p,a)=>p.getByRole('row').filter({hasText:a.id});
 async function openRowMenu(row){const details=row.locator('details');if(await details.getAttribute('open')===null)await details.locator('summary').click();}
 for(const a of apps){
  await manager.getByRole('button',{name:'插件目录',exact:true}).click();
  await manager.locator('input[type=file]').setInputFiles(a.file);
  await manager.getByRole('button',{name:'检查安装包',exact:true}).click();
  await manager.getByRole('button',{name:'确认安装文件',exact:true}).click();await manager.locator('#installed-plugins').waitFor();
  await row(manager,a).getByText('已停用',{exact:true}).waitFor();
  await row(other,a).getByText('已停用',{exact:true}).waitFor();
  assert.equal(await nav(home).getByRole('link',{name:a.name,exact:true}).count(),0);
  await row(manager,a).getByRole('button',{name:'启用',exact:true}).click();
  await row(manager,a).getByRole('link',{name:'打开应用',exact:true}).waitFor();
  await nav(other).getByRole('link',{name:a.name,exact:true}).waitFor();
  await nav(home).getByRole('link',{name:a.name,exact:true}).waitFor();
 }
 assert.equal(await nav(home).getByRole('link').count(),3);for(const name of ['时间与日历','天气','时间进度','今日计划','重要倒计时','便签','快捷收藏'])await dashboard.getByRole('region',{name,exact:true}).waitFor();for(const name of ['我的应用','今日情报','网络连接','家谱档案'])assert.equal(await dashboard.getByRole('region',{name,exact:true}).count(),0);
 // Hold the destination's real catalog request, verifying navigation before it resolves.
 const menuGeometry=async()=>home.locator('.sidebar .nav-item').evaluateAll(items=>items.map(e=>{const r=e.getBoundingClientRect();return [e.getAttribute('aria-label'),r.x,r.y,r.width,r.height];}));
 const positions=await menuGeometry();let release,seen;const gate=new Promise(resolve=>{release=resolve;});const arrived=new Promise(resolve=>{seen=resolve;});let intercepted=false;
 const hold=async route=>{
  if(new URL(home.url()).pathname!=='/apps/ai.intelligence'||intercepted){await route.fallback();return;}
  intercepted=true;seen();
  await gate;
  await route.continue();
 };
 await home.route(base+'/api/plugins',hold);
 try{
  await nav(home).getByRole('link',{name:apps[0].name,exact:true}).click();
  await home.waitForURL(base+'/apps/ai.intelligence');
  await Promise.race([arrived,new Promise((_,reject)=>setTimeout(()=>reject(Error('destination request not intercepted')),2500))]);
  await home.getByLabel('加载应用',{exact:true}).waitFor({timeout:2000});
  assert.equal(await nav(home).getByRole('link').count(),3);
  assert.deepEqual(await menuGeometry(),positions,'menu order and coordinates must remain stable while loading');
 }finally{
  release();
  // Keep the handler registered until it has finished continuing the real request.
  await home.unrouteAll({behavior:'wait'});
 }
 await home.locator('iframe').waitFor();assert.ok(intercepted,'destination status request must be held');
 await home.getByRole('link',{name:'概览',exact:true}).click();await dashboard.getByRole('region',{name:'今日计划'}).waitFor();
 const tasksHome=dashboard.getByRole('region',{name:'今日计划'});await tasksHome.getByRole('textbox',{name:'新增待办'}).fill('fixture plan');await tasksHome.getByRole('button',{name:'添加'}).click();await tasksHome.getByRole('checkbox').click();await home.waitForFunction(()=>JSON.parse(localStorage.getItem('lifeos.home.dashboard.v1')).tasks[0]?.done===true);
 await dashboard.getByRole('textbox',{name:'个人便签'}).fill('fixture note');await home.waitForFunction(()=>JSON.parse(localStorage.getItem('lifeos.home.dashboard.v1')).note==='fixture note');await dashboard.getByText('自动保存',{exact:false}).waitFor();await home.reload();await tasksHome.getByRole('checkbox').waitFor();assert.equal(await tasksHome.getByRole('checkbox').isChecked(),true);assert.equal(await dashboard.getByRole('textbox',{name:'个人便签'}).inputValue(),'fixture note');
 await tasksHome.getByRole('button',{name:'删除待办 fixture plan'}).click();await dashboard.getByRole('textbox',{name:'个人便签'}).fill('');
 const weather=dashboard.getByRole('region',{name:'天气',exact:true});await weather.getByRole('combobox',{name:'天气城市'}).selectOption('shenzhen');await home.route('**/api/home-weather',r=>r.fulfill({status:503,contentType:'application/json',body:'{}'}));await weather.getByRole('button',{name:'查询天气'}).click();await weather.getByRole('alert').waitFor();await home.unroute('**/api/home-weather');await weather.getByRole('combobox',{name:'天气城市'}).selectOption('');
 assert.equal((await fetch(base+'/api/home-weather',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{"city":"shenzhen"}'})).status,403);
 assert.equal((await fetch(base+'/api/home-weather',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:'{"city":"unknown"}'})).status,400);
 const goalHome=dashboard.getByRole('region',{name:'重要倒计时'});await goalHome.getByRole('textbox',{name:'目标名称'}).fill('fixture goal');await goalHome.getByLabel('目标日期').fill('2030-01-01');await goalHome.getByRole('button',{name:'添加'}).click();
 const linksHome=dashboard.getByRole('region',{name:'快捷收藏'});await linksHome.getByRole('textbox',{name:'收藏名称'}).fill('fixture link');await linksHome.getByRole('textbox',{name:'收藏网址'}).fill('https://example.com/');await linksHome.getByRole('button',{name:'添加'}).click();
 await linksHome.getByRole('link',{name:'fixture link'}).waitFor();await home.reload();await goalHome.getByText('fixture goal',{exact:true}).waitFor();assert.equal(await linksHome.getByRole('link',{name:'fixture link'}).getAttribute('href'),'https://example.com/');await goalHome.getByRole('button',{name:'删除目标 fixture goal'}).click();await linksHome.getByRole('button',{name:'删除收藏 fixture link'}).click();
 for(const size of [{width:1280,height:900},{width:1440,height:900},...(process.env.LIFEOS_MOBILE_VISUAL==='1'?[{width:390,height:844},{width:320,height:700}]:[])]){
  const page=await browser.newPage({viewport:size});
  for(const a of apps){
   await page.goto(base);
   await page.getByRole('radio',{name:'浅色主题'}).check();
   assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
   await page.getByRole('radio',{name:'深色主题'}).check();
   assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
   await page.emulateMedia({colorScheme:'light'});
   await page.getByRole('radio',{name:'跟随系统主题'}).check();
   assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
   await page.emulateMedia({colorScheme:'dark'});
   await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
   await page.getByRole('radio',{name:'深色主题'}).check();
   assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
   const appLink=nav(page).getByRole('link',{name:a.name,exact:true});
   await appLink.waitFor();
   if(a.id==='ai.intelligence'){await page.getByRole('region',{name:'时间与日历'}).locator('.life-clock').waitFor();await page.getByRole('textbox',{name:'个人便签'}).fill('视觉验收示例');await noOverflow(page);await capture(page,'home-'+size.width+'-dark');await page.getByRole('radio',{name:'浅色主题'}).check();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');await capture(page,'home-'+size.width+'-light');await page.getByRole('radio',{name:'深色主题'}).check();}
   await appLink.click();
   await page.waitForURL(base+'/apps/'+a.id);
   for(const name of ['概览','插件管理','规划目录','操作日志','系统设置'])await page.getByRole('link',{name,exact:true}).waitFor();
   assert.equal(await nav(page).getByRole('link').count(),3);
   assert.equal(await page.getByRole('radio',{name:'深色主题'}).isChecked(),true);
   assert.equal(await page.locator('.theme-choices input:checked').count(),1);
   if(a.id==='family.graph'){
    const native=page.getByRole('region',{name:'家族辈分谱工作区'});await native.getByRole('button',{name:'新建我的家谱'}).waitFor();await noOverflow(page);
    assert.equal(await page.locator('iframe').count(),0);await page.getByRole('button',{name:'已保存报告',exact:true}).click();
   }
   if(a.id==='network.diagnostics'){
    const native=page.getByRole('region',{name:'网络诊断',exact:true});await native.getByRole('button',{name:'开始检测',exact:true}).waitFor();assert.equal(await page.locator('iframe').count(),0);await noOverflow(page);
    await capture(page,'network-empty-'+size.width+'-dark');
    await page.getByRole('button',{name:'已保存报告',exact:true}).click();
   }
   const iframe=page.locator('iframe[title="'+a.name+' 应用页面"]');
   await iframe.waitFor();assert.equal(await iframe.getAttribute('sandbox'),'');assert.equal(await iframe.getAttribute('src'),origin+'/view/'+a.id);
   const frame=page.frameLocator('iframe[title="'+a.name+' 应用页面"]');
   await frame.getByRole('heading',{name:a.heading,exact:true}).first().waitFor();
   await capture(page,a.id+'-'+size.width+'-dark');
   assert.equal(await frame.locator('script').count(),0);
   const external=page.getByRole('link',{name:'新标签查看'});assert.equal(await external.getAttribute('href'),origin+'/view/'+a.id);assert.equal(await external.getAttribute('rel'),'noopener noreferrer');
   const refreshResponse=page.waitForResponse(r=>r.url()===origin+'/view/'+a.id&&r.status()===200);await page.getByRole('button',{name:'刷新页面',exact:true}).click();await refreshResponse;await frame.getByRole('heading',{name:a.heading,exact:true}).first().waitFor();
   if(a.id==='ai.intelligence'){
    await page.getByRole('button',{name:'任务与每日调度',exact:true}).click();
    const tasks=page.getByRole('region',{name:'业务任务记录'});
    await tasks.waitFor();await tasks.getByRole('region',{name:'每日情报调度设置'}).waitFor();
    await tasks.getByRole('button',{name:'发起情报刷新'}).waitFor();await capture(page,'ai-tasks-'+size.width+'-dark');
    assert.equal(await iframe.count(),0);
    assert.equal(await page.getByRole('button',{name:'刷新页面',exact:true}).count(),0);
    assert.equal(await page.getByRole('button',{name:'任务与每日调度',exact:true}).getAttribute('aria-pressed'),'true');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByRole('button',{name:'情报报告',exact:true}).click();
    await iframe.waitFor();await frame.getByRole('heading',{name:a.heading,exact:true}).first().waitFor();
    assert.equal(await tasks.count(),0);
    await page.getByRole('button',{name:'收件箱',exact:true}).click();
    const inbox=page.getByRole('region',{name:'本地情报收件箱'});await inbox.waitFor();
    await inbox.getByText('首次实际日报入箱后显示记录。',{exact:true}).waitFor();await capture(page,'ai-inbox-'+size.width+'-dark');
    assert.equal(await iframe.count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await page.getByRole('button',{name:'情报报告',exact:true}).click();await iframe.waitFor();
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  await page.goto(base+'/plugins');await page.getByRole('row').filter({hasText:apps[0].id}).waitFor();await noOverflow(page);assert.equal(await page.locator('.plugin-health-copy').count(),0);assert.equal(await page.locator('#install-guide').count(),0);assert.deepEqual(await page.getByRole('group',{name:'插件管理分类'}).getByRole('button').allTextContents(),['已安装','插件目录','可用更新']);if(size.width<=390){await page.getByText('横向滑动查看完整状态及操作。',{exact:true}).waitFor();assert.ok(await page.locator('.manager-table-scroll').evaluate(e=>e.scrollWidth>e.clientWidth));}await capture(page,'manager-'+size.width+'-dark');
  const filter=page.getByRole('combobox',{name:'筛选插件状态'});await filter.selectOption('disabled');await page.getByText('没有匹配插件',{exact:true}).waitFor();await filter.selectOption('enabled');await page.getByRole('row').filter({hasText:apps[0].id}).waitFor();await filter.selectOption('all');
  await page.getByRole('radio',{name:'浅色主题'}).check();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');await capture(page,'manager-'+size.width+'-light');await page.reload();await page.getByRole('radio',{name:'浅色主题'}).waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  // Reload initially renders the status filter disabled until the real catalog read.
  // Wait for readiness and prove focus was acquired before pressing the single Tab.
  await page.waitForFunction(()=>{const e=document.querySelector('select[aria-label="筛选插件状态"]');return e instanceof HTMLSelectElement&&!e.disabled;});
  await filter.focus();assert.ok(await filter.evaluate(e=>document.activeElement===e),'status filter did not receive keyboard focus at '+size.width);
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(()=>document.activeElement instanceof HTMLInputElement&&document.activeElement.getAttribute('aria-label')==='搜索插件'),'filter-to-search Tab order at '+size.width);await noOverflow(page);await page.close();
 }
 await home.getByRole('link',{name:'规划目录',exact:true}).click();
 await home.getByText('历史规划目录仅供查阅',{exact:false}).waitFor();
 assert.equal(await home.getByRole('switch').count(),0);assert.equal(await home.getByRole('button',{name:'安装登记',exact:true}).count(),0);
 // Native task UI remains subject to actual installed/effective status.
 const ai=await browser.newPage();await ai.goto(base+'/apps/'+apps[0].id);
 await ai.getByRole('button',{name:'任务与每日调度',exact:true}).click();
 const aiTasks=ai.getByRole('region',{name:'业务任务记录'});await aiTasks.waitFor();
 const failHealth=route=>route.fulfill({status:503,contentType:'application/json',body:'{}'});
 await ai.route(base+'/api/plugins?health=static',failHealth);
 await ai.waitForResponse(r=>r.url()===base+'/api/plugins?health=static'&&r.status()===503);
 await aiTasks.waitFor();assert.equal(await aiTasks.count(),1);
 await ai.getByRole('button',{name:'情报报告',exact:true}).click();
 await ai.getByText('独立页面服务不可用或存储不匹配。',{exact:false}).waitFor();
 await ai.getByRole('button',{name:'任务与每日调度',exact:true}).click();await aiTasks.waitFor();
 await ai.unroute(base+'/api/plugins?health=static',failHealth);
 const failStatus=route=>route.fulfill({status:503,contentType:'application/json',body:'{}'});
 await ai.route(base+'/api/plugins',failStatus);
 await ai.getByRole('heading',{name:'应用状态暂不可用'}).waitFor({timeout:15000});
 assert.equal(await aiTasks.count(),0);
 await ai.unroute(base+'/api/plugins',failStatus);
 await aiTasks.waitFor({timeout:15000});
 await openRowMenu(row(manager,apps[0]));await row(manager,apps[0]).getByRole('button',{name:'停用',exact:true}).click();
 await row(other,apps[0]).getByText('已停用',{exact:true}).waitFor();
 await ai.getByRole('heading',{name:'应用未启用或不可用'}).waitFor({timeout:15000});
 assert.equal(await aiTasks.count(),0);
 await row(manager,apps[0]).getByRole('button',{name:'启用',exact:true}).click();
 await aiTasks.waitFor({timeout:15000});await ai.close();
 // Explicitly observe a concurrent disable in an already-open app and management tab.
 const active=await browser.newPage();await active.goto(base+'/apps/'+apps[1].id);
 await active.getByRole('region',{name:'网络诊断',exact:true}).waitFor();
 await openRowMenu(row(manager,apps[1]));await row(manager,apps[1]).getByRole('button',{name:'停用',exact:true}).click();
 await row(other,apps[1]).getByText('已停用',{exact:true}).waitFor();
 await nav(other).getByRole('link',{name:apps[1].name,exact:true}).waitFor({state:'detached'});
 await active.getByRole('region',{name:'网络诊断',exact:true}).waitFor({state:'detached'});await active.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();
 await row(manager,apps[1]).getByRole('button',{name:'启用',exact:true}).click();
 await active.getByRole('region',{name:'网络诊断',exact:true}).waitFor();
 for(const a of apps){
  await openRowMenu(row(manager,a));await row(manager,a).getByRole('button',{name:'停用',exact:true}).click();
  await row(manager,a).getByText('已停用',{exact:true}).waitFor();
  await openRowMenu(row(manager,a));await row(manager,a).getByRole('button',{name:'卸载',exact:true}).click();
  await manager.getByRole('button',{name:'下一步',exact:true}).click();
  await manager.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();
  await row(manager,a).waitFor({state:'detached'});await row(other,a).waitFor({state:'detached'});
  assert.equal((await fetch(origin+'/view/'+a.id)).status,404);
 }
 await nav(other).getByText('暂无已启用应用',{exact:true}).waitFor();await home.getByRole('link',{name:'概览',exact:true}).click();await dashboard.getByRole('region',{name:'今日计划'}).waitFor();
 console.log('Three real business packages: install/enable, desktop workspace (optional mobile), cross-tab management, read-only planning, disable/uninstall passed.');
}finally{await browser.close();}
