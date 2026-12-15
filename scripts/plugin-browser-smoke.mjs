import {verifyInstallReceipts} from './install-receipt-browser-smoke.mjs';
import {verifyPluginCenterSync} from '../tests/browser/plugin-center-sync.mjs';
import { execFileSync as runFixtureRefresh } from 'node:child_process';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile,writeFile,access,rm,mkdir,watch } from 'node:fs/promises';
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
 // Reuse this browser, with separate contexts and intercepted transport.
 await verifyInstallReceipts(browser, 'http://127.0.0.1:43127');
 await verifyPluginCenterSync(browser, 'http://127.0.0.1:43127');
 const session=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light'});
 const page=await session.newPage();
 async function openAdvanced(label){const routes={'服务管理':'settings&section=services','交付协调':'settings&section=delivery','动态工具':'settings&section=managed','权限审批':'settings&section=approvals','运行记录':'audit&section=runs','卸载事务':'audit&section=removal','业务任务':'audit&section=tasks'};if(new URL(page.url()).pathname==='/plugins'){const disclosure=page.locator('details.manager-help');if(await disclosure.getAttribute('open')===null)await disclosure.locator('summary').click();await disclosure.getByRole('link',{name:label,exact:true}).click();await page.waitForURL('**/?page='+routes[label]);}else await page.goto('http://127.0.0.1:43127/?page='+routes[label]);}

 await page.goto('http://127.0.0.1:43127/plugins');
 await page.getByRole('radio',{name:'浅色主题'}).check();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 // Delivery tasks are private local coordination data; no network fixture is
 // reported as actual GitHub CI. Exercise real browser persistence and CAS.
 await openAdvanced('交付协调');
 const delivery=page.getByRole('region',{name:'插件交付协调'});
 await delivery.getByRole('button',{name:'新增交付任务'}).click();
 let drawer=page.getByRole('dialog',{name:'交付任务详情'});
 await drawer.getByLabel('任务',{exact:true}).fill('fixture delivery task');
 await drawer.getByLabel('窗口',{exact:true}).fill('fixture A');
 await drawer.getByLabel('交付状态',{exact:true}).selectOption('doing');
 await drawer.getByRole('button',{name:'保存记录'}).click();
 await delivery.getByText('fixture delivery task',{exact:true}).waitFor();
 const deliveryUrl='http://127.0.0.1:43127/api/plugin-delivery';
 const original=await (await fetch(deliveryUrl)).json();assert.equal(original.rows.length,1);
 const deliveryPost=(body,origin='http://127.0.0.1:43127')=>fetch(deliveryUrl,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const {id,updatedAt,...record}=original.rows[0];
 assert.equal((await deliveryPost({revision:original.revision,id:null,record},'https://example.com')).status,403);
 await delivery.getByRole('row').filter({hasText:'fixture delivery task'}).getByRole('button',{name:'详情'}).click();
 await drawer.getByRole('button',{name:'GitHub',exact:true}).click();
 await drawer.getByLabel('关联 PR 编号').fill('133');
 // Deterministic UI transport fixture; live GitHub is tested separately
 // through the actual server helper in the delivery-live-probe job.
 const fixtureHead='a'.repeat(40);
 const fixtureUrl=deliveryUrl+'?pr=133';
 await page.route(fixtureUrl,r=>r.fulfill({json:{pr:133,title:'fixture GitHub PR',branch:'product/fixture',base:'main',head:fixtureHead,state:'open',draft:true,mergeable:true,checkedAt:'2026-12-12T00:00:00Z',totalRuns:1,runs:[{id:12,name:'Business application workspace',status:'completed',conclusion:'success',attempt:2,browserSteps:[{jobId:99,name:'Real business packages and workspace lifecycle (fictional/offline data)',conclusion:'failure'}]}]}}));
 await drawer.getByRole('button',{name:'查询 GitHub 实时状态'}).click();
 await drawer.getByText(fixtureHead,{exact:true}).waitFor();
 await drawer.getByText('success · attempt 2',{exact:true}).waitFor();
 await drawer.getByText('failure',{exact:false}).waitFor();
 await page.unroute(fixtureUrl);
 await page.route(fixtureUrl,r=>r.fulfill({status:503,json:{error:'fixture GitHub unavailable'}}));
 await drawer.getByRole('button',{name:'查询 GitHub 实时状态'}).click();
 await drawer.getByRole('alert').getByText('fixture GitHub unavailable').waitFor();
 assert.equal(await drawer.getByText(fixtureHead,{exact:true}).count(),0);
 await page.unroute(fixtureUrl);
 console.log('Delivery GitHub UI fixture: exact head, attempt, browser failure and unavailable state passed.');

 await drawer.getByRole('button',{name:'验收',exact:true}).click();
 await drawer.getByLabel('验收步骤').fill('fixture acceptance steps');
 await drawer.getByLabel('实际结果与证据（脱敏）').fill('fixture result');
 // A second writer updates the same snapshot; stale drawer save must fail.
 assert.equal((await deliveryPost({revision:original.revision,id:null,record:{...record,window:'fixture B',title:'fixture second task'}})).status,200);
 await drawer.getByRole('button',{name:'保存记录'}).click();
 await drawer.getByRole('alert').getByText('交付记录已变化，请刷新后再提交').waitFor();
 await drawer.getByRole('button',{name:'关闭'}).click();
 await delivery.getByRole('button',{name:'刷新记录'}).click();
 await delivery.getByText('fixture second task',{exact:true}).waitFor();
 assert.equal(await delivery.getByText('多窗口并行 · 需协调',{exact:true}).count(),2);
 await delivery.getByRole('combobox',{name:'交付优先级'}).selectOption('P1');
 await delivery.getByText('没有匹配任务',{exact:true}).waitFor();
 await delivery.getByRole('combobox',{name:'交付优先级'}).selectOption('all');
 await page.reload();await openAdvanced('交付协调');
 await delivery.getByText('fixture delivery task',{exact:true}).waitFor();
 await page.setViewportSize({width:1440,height:900});
 await delivery.getByRole('row').filter({hasText:'fixture delivery task'}).getByRole('button',{name:'详情'}).click();
 await drawer.getByRole('button',{name:'关闭'}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await drawer.getByRole('button',{name:'关闭'}).click();
 await page.setViewportSize({width:1440,height:900});
 console.log('Delivery browser: private persisted records, filtering, drawer, cross-window conflict and stale write rejection passed.');

 await openAdvanced('卸载事务');
 const removal=page.getByRole('region',{name:'卸载事务状态'});
 await removal.getByText('当前无待处理事务',{exact:true}).waitFor();
 const statusResponse=await fetch('http://127.0.0.1:43127/api/plugin-removal-status');
 assert.equal(statusResponse.status,200);assert.equal((await statusResponse.json()).state,'idle');
 assert.equal((await fetch('http://127.0.0.1:43127/api/plugin-removal-status',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 assert.equal((await fetch('http://127.0.0.1:43127/api/plugin-removal-status',{method:'POST'})).status,405);
 await openAdvanced('业务任务');
 const tasks=page.getByRole('region',{name:'业务任务记录'});
 await tasks.getByText('暂无匹配业务任务').waitFor();
 const taskResponse=await fetch('http://127.0.0.1:43127/api/kernel-tasks');
 assert.equal(taskResponse.status,200);assert.equal((await taskResponse.json()).total,0);
 assert.equal((await fetch('http://127.0.0.1:43127/api/kernel-tasks',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 assert.equal((await fetch('http://127.0.0.1:43127/api/kernel-tasks',{method:'POST'})).status,403);
 const taskPost=body=>fetch('http://127.0.0.1:43127/api/kernel-tasks',{method:'POST',headers:{'Origin':'http://127.0.0.1:43127','Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await taskPost({action:'run',task:'arbitrary.command',command:'whoami'})).status,400);
 assert.equal((await taskPost({action:'preview',task:'ai.intelligence.refresh'})).status,409);
 await openAdvanced('运行记录');
 const runs=page.getByRole('region',{name:'实验运行记录'});
 await runs.getByText('ci.completed',{exact:true}).waitFor();
 await runs.getByText('ci.uncertain',{exact:true}).waitFor();
 await runs.getByRole('button',{name:'需核查',exact:true}).click();
 await runs.getByText('ci.completed',{exact:true}).waitFor({state:'detached'});
 await runs.getByRole('textbox',{name:'搜索运行记录'}).fill('missing');
 await runs.getByText('暂无匹配运行记录').waitFor();
 await openAdvanced('动态工具');
 const managed=page.getByRole('region',{name:'动态工具'});
 await managed.getByText('managed.fixture',{exact:true}).waitFor();
 await managed.getByText('审批 ID 匹配',{exact:true}).waitFor();
 await managed.getByRole('textbox',{name:'搜索动态工具'}).fill('missing');
 await managed.getByText('暂无匹配动态工具').waitFor();
 await openAdvanced('权限审批');
 const approvals=page.getByRole('region',{name:'插件权限审批'});
 await approvals.getByText('ci.completed',{exact:true}).waitFor();
 await approvals.getByText('ci.uncertain',{exact:true}).waitFor();
 await approvals.getByRole('button',{name:'已撤销',exact:true}).click();
 await approvals.getByText('ci.completed',{exact:true}).waitFor({state:'detached'});
 await approvals.getByRole('textbox',{name:'搜索审批记录'}).fill('missing');
 await approvals.getByText('暂无匹配审批记录').waitFor();
 await openAdvanced('服务管理');await page.getByText('页面服务就绪',{exact:true}).waitFor();
 await page.getByRole('button',{name:'检测服务',exact:true}).click();
 await page.goto('http://127.0.0.1:43127/plugins');
 await page.getByRole('radio',{name:'浅色主题'}).check();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 await page.getByText('暂无已安装插件，请查看内置插件安装引导或选择安装包。').waitFor();
 async function install(file=process.argv[2]){
  await page.getByRole('button',{name:'插件目录',exact:true}).click();
  await page.locator('input[type=file]').setInputFiles(file);
  await page.getByRole('button',{name:'检查安装包',exact:true}).click();
  await page.getByRole('button',{name:'确认安装文件',exact:true}).click();
  await page.locator('#installed-plugins').waitFor();
 }
 await install();
 const row=page.getByRole('row').filter({hasText:'ci.web'});
 await row.getByText('已停用',{exact:true}).waitFor();
 const primaryTabs=page.getByRole('group',{name:'插件管理分类'});assert.deepEqual(await primaryTabs.getByRole('button').allTextContents(),['已安装','插件目录','可用更新']);
 await row.getByRole('button',{name:'详情',exact:true}).click();
 const installedDetail=page.getByRole('dialog',{name:'插件生命周期抽屉'});await installedDetail.getByRole('region',{name:'生命周期详情'}).waitFor();await installedDetail.getByRole('button',{name:'关闭详情'}).click();
 await page.getByRole('button',{name:'可用更新',exact:true}).click();await page.getByRole('region',{name:'可用更新'}).waitFor();
 await page.getByRole('button',{name:'插件目录',exact:true}).click();
 const catalog=page.getByRole('region',{name:'统一插件目录'});
 await catalog.getByRole('row').filter({hasText:'ci.web'}).waitFor();
 await catalog.getByRole('row').filter({hasText:'managed.fixture'}).waitFor();
 assert.equal(await catalog.getByRole('row').filter({hasText:'ci.web'}).locator('small.sr-only').textContent(),'ci.web');
 await catalog.getByRole('button',{name:'已发现',exact:true}).click();
 const deckRow=catalog.getByRole('row').filter({hasText:'webdeck.bookmarks'});
 await deckRow.getByText('未安装',{exact:true}).waitFor();
 await deckRow.getByRole('button',{name:'关系与影响'}).click();
 const lifeDrawer=page.getByRole('dialog',{name:'插件生命周期抽屉'});
 const lifeDetail=lifeDrawer.getByRole('region',{name:'生命周期详情'});
 await lifeDetail.getByText('可信内置注册包',{exact:true}).waitFor();
 await lifeDetail.getByText('未提供可执行更新',{exact:false}).waitFor();
 await lifeDetail.getByText('初始化与运行角色尚需独立预检',{exact:false}).waitFor();
 await lifeDetail.getByText('环境观测时间',{exact:true}).waitFor();
 await lifeDetail.getByText('部署检查与数据保护',{exact:true}).click();
 await lifeDetail.getByText('npm run --prefix plugins/webdeck/runtime check:deployment',{exact:true}).waitFor();
 await lifeDetail.getByText('已有数据库禁止执行 initialize-empty。',{exact:false}).waitFor();
 await lifeDrawer.getByRole('button',{name:'关闭详情'}).click();
 await catalog.getByRole('button',{name:'全部',exact:true}).click();
 console.log('Unified lifecycle browser: discovered vs installed, fixed package observation, unknown database state and detail drawer passed.');

 await catalog.locator('thead th').filter({hasText:'期望 / 激活资格'}).waitFor({state:'attached'});
 const catalogTool=catalog.locator('tbody tr').filter({hasText:'managed.fixture'});
 await catalogTool.getByText('期望开启',{exact:true}).waitFor();
 await catalogTool.getByText('具备激活资格',{exact:true}).waitFor();
 await catalog.getByRole('button',{name:'OCI 工具',exact:true}).click();
 await catalog.getByText('ci.web',{exact:true}).waitFor({state:'detached'});
 await catalog.getByRole('button',{name:'关系与影响',exact:true}).click();
 const impact=catalog.getByRole('region',{name:'依赖影响详情'});
 await impact.getByText('卸载影响范围（子模块优先）：managed.fixture',{exact:true}).waitFor();
 await catalog.getByRole('button',{name:'关闭详情',exact:true}).click();
 await catalog.getByRole('textbox',{name:'搜索插件目录'}).fill('missing');
 await catalog.getByText('暂无匹配插件').waitFor();
 await page.getByRole('button',{name:'已安装',exact:true}).click();
 await row.getByText('已停用',{exact:true}).waitFor();
 const owner=createHash('sha256').update('ci.web').digest('hex');
 const note=join(process.env.LIFEOS_PLUGIN_HOME,'business',owner,'notes','fixture.txt');
 await writeFile(note,'retained through reinstall');
 await row.getByRole('button',{name:'启用',exact:true}).click();
 await row.getByText('已启用',{exact:true}).waitFor();
 if(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR){
  const dir=process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR;await mkdir(dir,{recursive:true});
  const visual=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
  try{
   for(const width of [1440]){
    await visual.setViewportSize({width,height:900});
    await visual.goto('http://127.0.0.1:43127/plugins');
    const installed=visual.locator('#installed-plugins');await installed.getByRole('row').filter({hasText:'ci.web'}).getByText('已启用',{exact:true}).waitFor();
    for(const theme of ['light']){
     await visual.getByRole('radio',{name:'浅色主题'}).check();
     await visual.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
     assert.ok(await visual.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
     assert.equal(await visual.locator('.plugin-health-copy').count(),0);
     assert.equal(await visual.locator('#install-local-plugin').count(),0);
     assert.deepEqual(await visual.getByRole('group',{name:'插件管理分类'}).getByRole('button').allTextContents(),['已安装','插件目录','可用更新']);
     assert.equal(await installed.getByRole('button',{name:'开发者预览',exact:true}).count(),0);
     await visual.screenshot({path:join(dir,'installed-'+width+'-'+theme+'.png'),fullPage:true,animations:'disabled'});
     if(width===1440){
      await installed.getByRole('row').filter({hasText:'ci.web'}).getByRole('button',{name:'详情',exact:true}).click();
      const detail=visual.getByRole('dialog',{name:'插件生命周期抽屉'});await detail.getByRole('region',{name:'生命周期详情'}).waitFor();
      await visual.screenshot({path:join(dir,'detail-'+width+'-'+theme+'.png'),animations:'disabled'});await detail.getByRole('button',{name:'关闭详情'}).click();
     }
     if(width===1440){
      await visual.getByRole('button',{name:'插件目录',exact:true}).click();await visual.getByRole('region',{name:'统一插件目录'}).getByRole('row').filter({hasText:'ci.web'}).waitFor();
      await visual.screenshot({path:join(dir,'catalog-'+theme+'.png'),fullPage:true,animations:'disabled'});
      await visual.getByRole('button',{name:'可用更新',exact:true}).click();await visual.getByText('当前可信内置注册包暂无可执行更新。',{exact:true}).waitFor();
      await visual.screenshot({path:join(dir,'updates-'+theme+'.png'),fullPage:true,animations:'disabled'});
      await visual.getByRole('button',{name:'已安装',exact:true}).click();await installed.getByRole('row').filter({hasText:'ci.web'}).waitFor();
     }
    }
   }
  }finally{await visual.close();}
   console.log('Plugin manager actual Chromium fixture: 4 desktop light screenshots, layout and contextual controls.');
 }
 // Actual workspace navigation: management state, home, direct route and disable in another tab.
 const appNav=page.getByRole('navigation',{name:'已启用应用'});
 await appNav.getByRole('link',{name:'Web smoke',exact:true}).waitFor();
 const workspace=await session.newPage(); // a real sibling tab shares same-origin storage
 await workspace.goto('http://127.0.0.1:43127/');await workspace.getByRole('radio',{name:'浅色主题'}).check();
 await workspace.getByRole('navigation',{name:'已启用应用'}).getByRole('link',{name:'Web smoke',exact:true}).click();
 const appFrame=workspace.locator('iframe[title="Web smoke 应用页面"]');
 await appFrame.waitFor();assert.equal(await appFrame.getAttribute('sandbox'),'');
 await workspace.frameLocator('iframe[title="Web smoke 应用页面"]').getByRole('heading',{name:'LifeOS 插件示例'}).waitFor();
 assert.equal(await row.getByRole('link',{name:'打开应用',exact:true}).count(),0);
 await row.getByRole('button',{name:'详情',exact:true}).click();await page.getByRole('dialog',{name:'插件生命周期抽屉'}).getByRole('button',{name:'开发者预览',exact:true}).click();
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
 const idleReads=[];
 const observeIdle=request=>{if(request.method()==='GET'&&new URL(request.url()).pathname==='/api/plugins')idleReads.push(request.url());};
 page.on('request',observeIdle);workspace.on('request',observeIdle);
 await new Promise(resolve=>setTimeout(resolve,3400));
 page.off('request',observeIdle);workspace.off('request',observeIdle);
 assert.deepEqual(idleReads,[],'mounted plugin pages must not poll at idle');
 await row.getByRole('button',{name:'停用',exact:true}).click();
 await row.getByText('已停用',{exact:true}).waitFor();await iframe.waitFor({state:'detached'});
 await appNav.getByRole('link',{name:'Web smoke',exact:true}).waitFor({state:'detached'});
 await appFrame.waitFor({state:'detached',timeout:12000});await workspace.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();await workspace.close();
 console.log('Actual enabled app navigation, workspace and cross-tab disable passed');assert.equal((await fetch('http://127.0.0.1:3001/view/ci.web')).status,404);
 await row.getByRole('button',{name:'卸载',exact:true}).click();
 await page.getByRole('button',{name:'下一步',exact:true}).click();
 assert.equal(await page.getByRole('radio',{name:'保留业务数据（默认）'}).isChecked(),true);
 await page.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();
 await page.getByText('暂无已安装插件，请查看内置插件安装引导或选择安装包。').waitFor();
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
 await page.getByText('暂无已安装插件，请查看内置插件安装引导或选择安装包。').waitFor();
 await assert.rejects(access(note),e=>e.code==='ENOENT');
 assert.equal((await fetch('http://127.0.0.1:3001/view/ci.web')).status,404);
 console.log('Chromium plugin interaction, isolated static page, retention, reinstall and purge smoke passed');
 if(process.argv[3]){
  await install(process.argv[3]);
  const intel=page.getByRole('row').filter({hasText:'ai.intelligence'});
  await intel.getByRole('button',{name:'启用',exact:true}).click();
  await intel.getByText('已启用',{exact:true}).waitFor();
  await intel.getByRole('button',{name:'详情',exact:true}).click();await page.getByRole('dialog',{name:'插件生命周期抽屉'}).getByRole('button',{name:'开发者预览',exact:true}).click();
  await page.getByRole('button',{name:'独立页面',exact:true}).click();
  const intelligence=page.frameLocator('iframe[title="插件独立页面"]');
  await intelligence.getByRole('heading',{name:'AI 产品情报',exact:true}).waitFor();
  await intelligence.getByRole('heading',{name:'ChatGPT 产品更新',exact:true}).waitFor();
  await intelligence.getByText('Fixture ChatGPT update',{exact:true}).waitFor();
  await intelligence.getByRole('heading',{name:'OpenAI Codex',exact:true}).waitFor();
  await intelligence.getByRole('heading',{name:'Google Gemini CLI',exact:true}).waitFor();
  assert.equal(await intelligence.locator('script').count(),0);
  runFixtureRefresh(process.execPath,['--experimental-strip-types','scripts/ai-intelligence-refresh-fixture.ts'],{stdio:'inherit',timeout:20000});
  const refreshed=await fetch('http://127.0.0.1:3001/view/ai.intelligence');
  assert.equal(refreshed.status,200);assert.match(await refreshed.text(),/Refreshed fixture stable/);
  await page.reload();
  await intel.getByText('已启用',{exact:true}).waitFor();
  await intel.getByRole('button',{name:'详情',exact:true}).click();await page.getByRole('dialog',{name:'插件生命周期抽屉'}).getByRole('button',{name:'开发者预览',exact:true}).click();
  await page.getByRole('button',{name:'独立页面',exact:true}).click();
  await intelligence.getByText('Refreshed fixture stable',{exact:true}).first().waitFor();
  await intelligence.getByText('Refreshed fixture ChatGPT update',{exact:true}).waitFor();

  await openAdvanced('业务任务');
  const previewPanel=page.getByRole('region',{name:'业务任务记录'});
  const previewResponse=page.waitForResponse(r=>r.url().endsWith('/api/kernel-tasks')&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='preview');
  await previewPanel.getByRole('button',{name:'发起情报刷新'}).click();
  assert.equal((await previewResponse).status(),200,'intelligence preview must bind to the active installation');
  await previewPanel.getByRole('button',{name:'确认执行'}).waitFor();
  await previewPanel.getByRole('button',{name:'返回',exact:true}).click();
  assert.equal((await taskPost({action:'run',task:'ai.intelligence.refresh',token:'0'.repeat(64),sha256:'0'.repeat(64),confirm:'ai.intelligence.refresh'})).status,409);
  assert.equal((await taskPost({action:'cancel',id:'00000000-0000-0000-0000-000000000000',confirm:'wrong'})).status,400);
  const taskPanel=previewPanel;
  const schedulePanel=page.getByRole('region',{name:'每日情报调度设置'});
  const scheduleUrl='http://127.0.0.1:43127/api/kernel-schedule';
  const scheduleState=async()=>{const response=await fetch(scheduleUrl);assert.equal(response.status,200);return response.json();};
  const schedulePost=body=>fetch(scheduleUrl,{method:'POST',headers:{Origin:'http://127.0.0.1:43127','Content-Type':'application/json'},body:JSON.stringify(body)});
  const scheduleButton=schedulePanel.getByRole('button',{name:'授权每日情报',exact:true});
  await schedulePanel.getByText('未授权',{exact:true}).waitFor();
  await schedulePanel.getByText('已启用',{exact:true}).waitFor();
  assert.equal((await fetch(scheduleUrl,{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{"action":"preview"}'})).status,403);
  assert.equal((await schedulePost({action:'start-worker',command:'whoami'})).status,400);
  await scheduleButton.click();
  const approveButton=schedulePanel.getByRole('button',{name:'确认授权',exact:true});
  await approveButton.waitFor();assert.equal(await approveButton.isDisabled(),true);
  await schedulePanel.getByRole('checkbox').check();await approveButton.click();
  await schedulePanel.getByText('已授权',{exact:true}).waitFor();
  const approved=await scheduleState();assert.equal(approved.grant.scope,'daily-local-inbox');assert.equal(approved.workerLock,false);
  assert.equal(approved.grant.lastDay,null);assert.equal('revision' in approved.grant,false);
  assert.equal((await schedulePost({action:'revoke',grantId:approved.grant.id,confirm:'wrong'})).status,400);
  await schedulePanel.getByRole('button',{name:'撤销调度授权'}).click();
  await schedulePanel.getByRole('button',{name:'确认撤销',exact:true}).click();
  await schedulePanel.getByText('已撤销',{exact:true}).waitFor();
  assert.equal((await scheduleState()).grant.state,'revoked');
  await scheduleButton.click();await approveButton.waitFor();
  const failSchedule=async route=>{if(route.request().method()==='GET')await route.fulfill({status:503,contentType:'application/json',body:'{"error":"fixture"}'});else await route.continue();};
  await page.route('**/api/kernel-schedule',failSchedule);
  await schedulePanel.getByRole('button',{name:'刷新调度'}).click();
  await schedulePanel.getByText(/调度操作已暂停/).waitFor();
  assert.equal(await scheduleButton.isDisabled(),true);await approveButton.waitFor({state:'detached'});
  await page.unroute('**/api/kernel-schedule',failSchedule);
  await schedulePanel.getByRole('button',{name:'刷新调度'}).click();
  await schedulePanel.getByText(/调度操作已暂停/).waitFor({state:'detached'});
  assert.equal(await scheduleButton.isEnabled(),true);
  console.log('Actual browser daily schedule approval, revocation, scope, local API and read failure gates passed');
  const taskState=async()=>{
   const response=await fetch('http://127.0.0.1:43127/api/kernel-tasks');
   assert.equal(response.status,200);return response.json();
  };
  const taskRunReply=()=>page.waitForResponse(r=>r.url().endsWith('/api/kernel-tasks')&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='run',{timeout:35000});
  await taskPanel.getByRole('button',{name:'发起情报刷新'}).click();
  const publishedReply=taskRunReply();
  await taskPanel.getByRole('button',{name:'确认执行'}).click();
  const published=await publishedReply;
  assert.equal(published.status(),200);const publishedBody=await published.json();assert.equal(publishedBody.state,'succeeded');
  await taskPanel.getByRole('row').filter({hasText:publishedBody.id}).getByText('已完成',{exact:true}).waitFor();
  const persisted=await taskState();
  assert.equal(persisted.total,1);assert.equal(persisted.records[0].id,publishedBody.id);assert.equal(persisted.records[0].state,'succeeded');
  assert.equal(persisted.records[0].historicalSources,0);
  assert.equal('expectedSha256' in persisted.records[0],false);assert.equal('sha256' in persisted.records[0],false);
  const businessPage=async()=>{const r=await fetch('http://127.0.0.1:3001/view/ai.intelligence');assert.equal(r.status,200);return r.text();};
  const savedPage=await businessPage();assert.match(savedPage,/Web fixture stable/);
  const gate=join(process.env.LIFEOS_DATA_DIR,'hold-kernel-collection');
  await writeFile(gate,'hold',{flag:'wx',mode:0o600});
  let cancelledReply;
  try{
   await taskPanel.getByRole('button',{name:'发起情报刷新'}).click();
   cancelledReply=taskRunReply();
   // The POST stays open during collection. Observe the next atomic receipt,
   // then request the running state once through the real manual refresh.
   const collecting=async()=>{
    const dir=join(process.env.LIFEOS_PLUGIN_HOME,'.kernel-tasks');
    for await(const event of watch(dir,{signal:AbortSignal.timeout(10000)})){
     if(event.filename?.endsWith('.json'))return;
    }
    throw Error('task receipt watcher closed before publication');
   };
   await Promise.all([collecting(),taskPanel.getByRole('button',{name:'确认执行'}).click()]);
   await taskPanel.getByRole('button',{name:'刷新任务',exact:true}).click();
   const cancelButton=taskPanel.getByRole('button',{name:'取消任务',exact:true});
   await cancelButton.waitFor({timeout:10000});
   const during=await taskState(),running=during.records.find(x=>x.state==='running');
   assert.equal(running.phase,'collecting');
   assert.equal((await taskPost({action:'cancel',id:publishedBody.id,confirm:publishedBody.id})).status,409);
   await cancelButton.click();
   const cancelReply=page.waitForResponse(r=>r.url().endsWith('/api/kernel-tasks')&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='cancel');
   await taskPanel.getByRole('button',{name:'确认取消',exact:true}).click();
   const accepted=await cancelReply;assert.equal(accepted.status(),200);
   assert.deepEqual(await accepted.json(),{id:running.id,state:'cancel-requested'});
   const requested=await taskState();assert.equal(requested.records.find(x=>x.id===running.id).phase,'cancel-requested');
  }finally{await rm(gate,{force:true});}
  const cancelled=await cancelledReply;assert.equal(cancelled.status(),200);
  const cancelledBody=await cancelled.json();assert.equal(cancelledBody.state,'cancelled');
  await taskPanel.getByRole('row').filter({hasText:cancelledBody.id}).getByText('已取消',{exact:true}).waitFor();
  assert.equal(await businessPage(),savedPage,'accepted cancellation must preserve published HTML');
  const after=await taskState();assert.equal(after.total,2);assert.equal(after.locked,false);assert.equal(after.running,0);
  await taskPanel.getByRole('textbox',{name:'搜索业务任务'}).fill(publishedBody.id);
  await taskPanel.getByRole('row').filter({hasText:cancelledBody.id}).waitFor({state:'detached'});
  await taskPanel.getByRole('row').filter({hasText:publishedBody.id}).waitFor();
  await taskPanel.getByRole('textbox',{name:'搜索业务任务'}).fill('');
  await taskPanel.getByRole('button',{name:'发起情报刷新'}).click();
  await taskPanel.getByRole('button',{name:'确认执行'}).waitFor();
  const failRead=async route=>{if(route.request().method()==='GET')await route.fulfill({status:503,contentType:'application/json',body:'{"error":"fixture"}'});else await route.continue();};
  await page.route('**/api/kernel-tasks',failRead);
  await taskPanel.getByRole('button',{name:'刷新任务'}).click();
  await taskPanel.getByText(/操作已暂停/).waitFor();
  assert.equal(await taskPanel.getByRole('button',{name:'发起情报刷新'}).isDisabled(),true);
  await taskPanel.getByRole('button',{name:'确认执行'}).waitFor({state:'detached'});
  await page.unroute('**/api/kernel-tasks',failRead);
  await taskPanel.getByRole('button',{name:'刷新任务'}).click();
  await taskPanel.getByText(/操作已暂停/).waitFor({state:'detached'});
  assert.equal(await taskPanel.getByRole('button',{name:'发起情报刷新'}).isEnabled(),true);
  await taskPanel.getByRole('button',{name:'需核查',exact:true}).click();
  await taskPanel.getByText('暂无匹配业务任务').waitFor();
  console.log('Actual browser task execution, durable cancellation and unchanged business page passed (deterministic upstream HTTP fixture)');
  await page.goto('http://127.0.0.1:43127/plugins');
 await page.getByRole('radio',{name:'浅色主题'}).check();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await intel.getByRole('button',{name:'停用',exact:true}).click();
  await intel.getByText('已停用',{exact:true}).waitFor();
  await intel.getByRole('button',{name:'卸载',exact:true}).click();
  await page.getByRole('button',{name:'下一步',exact:true}).click();
  await page.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();
  await page.getByText('暂无已安装插件，请查看内置插件安装引导或选择安装包。').waitFor();
  assert.equal((await fetch('http://127.0.0.1:3001/view/ai.intelligence')).status,404);
  console.log('AI intelligence independent plugin browser lifecycle passed (deterministic fixture)');
 }

 if(process.env.LIFEOS_DATA_DIR && process.env.LIFEOS_PLUGIN_HOME===join(process.env.LIFEOS_DATA_DIR,'plugin-store')){
  const {readingSmoke}=await import('../plugins/knowledge-reading/tests/browser.mjs');
  await readingSmoke(page);
 }
}finally{try{if(browser)await browser.close();}finally{probe.closeAllConnections();await new Promise(resolve=>probe.close(resolve));}}
