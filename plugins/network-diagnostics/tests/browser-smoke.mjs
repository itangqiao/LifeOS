import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'));
const {chromium}=require('playwright');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 const unexpected=[];
 await page.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&['43127','3001'].includes(u.port))return route.continue();
  unexpected.push(u.origin);return route.abort();
 });
 await page.goto('http://127.0.0.1:43127/?page=settings&section=services');
 await page.getByText('页面服务就绪',{exact:true}).waitFor();
 await page.goto('http://127.0.0.1:43127/plugins');
 await page.getByRole('button',{name:'插件目录',exact:true}).click();
 await page.locator('input[type=file]').setInputFiles(process.argv[2]);
 await page.getByRole('button',{name:'检查安装包',exact:true}).click();
 await page.getByRole('button',{name:'确认安装文件',exact:true}).click();
 const row=page.getByRole('row').filter({hasText:'network.diagnostics'});
 // Do not retry mutations or weaken lifecycle assertions. Capture actual HTTP evidence first.
 async function activate(enabled){
  const [response]=await Promise.all([
   page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/plugins'&&new URL(r.url()).searchParams.get('action')==='activate'),
   row.getByRole('button',{name:enabled?'启用':'停用',exact:true}).click()
  ]);
  const body=await response.json();
  assert.equal(response.status(),200,'activation HTTP '+response.status()+'; '+String(body.error??'no domain error').slice(0,240));
  const status=body.statuses?.find(s=>s.manifest.id==='network.diagnostics');
  assert.equal(status?.desiredEnabled,enabled,'activation response desired state');
  assert.equal(status?.effective,enabled,'activation response effective state');
 }
 await row.getByText('已停用',{exact:true}).waitFor();
 await activate(true);
 await row.getByText('已启用',{exact:true}).waitFor();
 await row.getByRole('button',{name:'详情',exact:true}).click();
 await page.getByRole('dialog',{name:'插件生命周期抽屉'}).getByRole('button',{name:'开发者预览',exact:true}).click();
 await page.getByRole('button',{name:'独立页面',exact:true}).click();
 const iframe=page.locator('iframe[title="插件独立页面"]');
 await iframe.waitFor();assert.equal(await iframe.getAttribute('sandbox'),'');
 const frame=page.frameLocator('iframe[title="插件独立页面"]');
 for(const name of ['网络质量与出口','路由与运营商证据','历史与监测'])await frame.getByText(name,{exact:true}).click();
 for(const heading of ['网络诊断中心','多目标质量采样','ICMP 逐跳路由','Globalping 全球探针','历史趋势与变化事件','监测事件与恢复'])await frame.getByRole('heading',{name:heading,exact:true}).waitFor();
 await frame.getByText('当前活动异常 2 条 · 本次状态变化 2 条',{exact:true}).waitFor();
 await frame.getByText('<script>fixture</script>',{exact:true}).waitFor();
 assert.equal(await frame.locator('script').count(),0);
 const details=frame.locator('details:not(.workspace-group)').filter({has:frame.getByText('www.google.com / IPv4 直连 / 3',{exact:true})});
 await details.locator('summary').click();assert.equal(await details.getAttribute('open'),'');
 await details.getByText('220',{exact:true}).waitFor();
 await details.getByRole('group',{name:'最近十四次中位 HTTPS 耗时'}).getByText('220 ms',{exact:true}).waitFor();
 assert.equal(await frame.locator('details.workspace-group').count(),4);
 await page.setViewportSize(process.env.LIFEOS_LEGACY_VIEWPORTS==='1' ? {width:390,height:844} : {width:2560,height:1440});
 await frame.getByRole('heading',{name:'网络诊断中心',exact:true}).waitFor();
 assert.equal(await frame.locator('body').evaluate(b=>b.scrollWidth<=b.clientWidth+1),true,'report should scroll tables rather than page');
 await page.setViewportSize({width:1440,height:900});
 await activate(false);
 await row.getByText('已停用',{exact:true}).waitFor();
 await iframe.waitFor({state:'detached'});
 assert.equal((await fetch('http://127.0.0.1:3001/view/network.diagnostics')).status,404);
 await row.getByRole('button',{name:'卸载',exact:true}).click();
 await page.getByRole('button',{name:'下一步',exact:true}).click();
 await page.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();
 await page.getByText('暂无已安装插件，请查看内置插件安装引导或选择安装包。').waitFor();
 assert.equal((await fetch('http://127.0.0.1:3001/view/network.diagnostics')).status,404);
 assert.deepEqual(unexpected,[]);
 console.log('Network diagnostics browser lifecycle, offline fixture and report layout passed');
}finally{await browser.close();}
