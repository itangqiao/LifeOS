// Existing business plugins over the opt-in local HTTPS shell. Fictional isolated fixtures only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:https';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {createShellHttps} from './webdeck-shell-https.mjs';
const env=process.env,base=env.LIFEOS_WEBDECK_PARENT_ORIGIN,staticOrigin='http://127.0.0.1:3001',evil='https://other.webdeck.test:3445';
assert.equal(base,'https://lifeos.webdeck.test:3444');assert.equal(env.LIFEOS_PLUGIN_HOME,join(env.LIFEOS_DATA_DIR,'plugin-store'));
const {chromium}=createRequire(join(env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const key=await readFile(env.LIFEOS_HTTPS_KEY),cert=await readFile(env.LIFEOS_HTTPS_CERT);
const manager=new FilesystemSupervisor(env.LIFEOS_PLUGIN_HOME);
const apps=[['ai.intelligence','AI 产品情报',process.argv[2]],['network.diagnostics','网络诊断中心',process.argv[3]],['family.graph','亲属关系图谱',process.argv[4]]];assert.ok(apps.every(a=>a[2]));
const gateway=createShellHttps({origin:base,deckOrigin:env.LIFEOS_WEBDECK_ORIGIN,port:3000,key,cert});
const attacker=createServer({key,cert},(req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<iframe src="'+staticOrigin+'/view/ai.intelligence"></iframe>');});
let browser;const installed=[];
const listen=(s,p)=>new Promise((resolve,reject)=>{s.once('error',reject);s.listen(p,'127.0.0.1',resolve);});
const capture=async(page,name)=>{if(env.LIFEOS_VISUAL_DIR){await mkdir(env.LIFEOS_VISUAL_DIR,{recursive:true});await page.screenshot({path:join(env.LIFEOS_VISUAL_DIR,'https-'+name+'.png'),fullPage:true});}};
try{
 for(const [id,,file] of apps){await manager.install(await readFile(file));installed.push(id);await manager.setEnabled(id,true,(await manager.status()).token);}
 await listen(gateway,3444);await listen(attacker,3445);
 browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP *.webdeck.test 127.0.0.1','--no-proxy-server','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 // Self-signed CI cert only, no production bypass.
 const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}});
 const page=await context.newPage();
 for(const [id,name] of apps){
  await page.goto(base+'/apps/'+id);if(id==='family.graph'){await page.getByRole('button',{name:'已保存报告',exact:true}).click();}
  const frame=page.locator('iframe[title="'+name+' 应用页面"]');await frame.waitFor();assert.equal(await frame.getAttribute('sandbox'),'');assert.equal(await frame.getAttribute('src'),staticOrigin+'/view/'+id);
  const content=page.frameLocator('iframe[title="'+name+' 应用页面"]');await content.getByRole('heading',{name,exact:true}).first().waitFor();assert.equal(await content.locator('script').count(),0);
  await capture(page,id+'-report');
  console.log('HTTPS existing static report passed',id);
  if(id==='ai.intelligence'){
   await page.getByRole('button',{name:'历史与日报',exact:true}).click();await page.getByLabel('日报观测日期').waitFor();await page.getByRole('heading',{name:'AI 情报时间线'}).waitFor();
   await page.getByRole('button',{name:'收件箱',exact:true}).click();const inbox=page.getByRole('region',{name:'本地情报收件箱'});await inbox.getByLabel('情报来源').waitFor();await inbox.getByText('Native inbox browser fixture <script>safe</script>',{exact:true}).waitFor();
   await page.getByRole('button',{name:'任务与每日调度',exact:true}).click();await page.getByRole('button',{name:'发起情报刷新'}).waitFor();await capture(page,'ai-native');
  }else if(id==='network.diagnostics'){
   await page.getByRole('button',{name:'实时诊断',exact:true}).click();const region=page.getByRole('region',{name:'网络诊断',exact:true});const start=region.getByRole('button',{name:'开始检测',exact:true});await start.waitFor();
   const response=page.waitForResponse(r=>r.url()===base+'/api/network-task'&&r.request().method()==='POST'&&r.status()===201);await start.click();const plan=await (await response).json();assert.equal(plan.state,'preview');assert.deepEqual(plan.events,[]);
   await region.getByRole('button',{name:'确认执行',exact:true}).waitFor();await region.getByRole('button',{name:'取消',exact:true}).click();assert.equal(await region.getByRole('button',{name:'确认执行',exact:true}).count(),0);await capture(page,'network-native');
  }else{
   await page.getByRole('button',{name:'家族辈分谱',exact:true}).click();const w=page.getByRole('region',{name:'家族辈分谱工作区'});await w.getByRole('button',{name:'新建我的家谱'}).click();await w.locator('[data-person="ego"]').waitFor();
   await w.getByRole('button',{name:'修改资料',exact:true}).click();await w.getByRole('region',{name:'家谱编辑'}).getByLabel('姓名',{exact:true}).fill('HTTPS 虚构本人');await w.getByRole('button',{name:'预检修改'}).click();await w.getByRole('button',{name:'确认保存',exact:true}).click();await w.getByText('已保存，档案已重新读取。',{exact:true}).waitFor();
   await page.reload();await w.locator('[data-person="ego"]').filter({hasText:'HTTPS 虚构本人'}).waitFor();await capture(page,'family-native');
   await w.getByRole('button',{name:'3D 关系图',exact:true}).click();await w.locator('canvas').waitFor();await capture(page,'family-3d');
  }
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.setViewportSize({width:1440,height:900});
  await manager.setEnabled(id,false,(await manager.status()).token);await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();
  await manager.setEnabled(id,true,(await manager.status()).token);
  console.log('HTTPS existing native workspace and disable gate passed',id);
 }
 const bad=await context.newPage();const blocked=bad.waitForEvent('console',{predicate:m=>/frame-ancestors|Refused to frame/i.test(m.text()),timeout:10000});await bad.goto(evil);await blocked;assert.equal(await bad.frameLocator('iframe').getByRole('heading',{name:'AI 产品情报',exact:true}).count(),0);
 console.log('All three existing HTTPS plugin reports/native workspaces and unrelated ancestor rejection passed');
}finally{
 await browser?.close();for(const s of [gateway,attacker])if(s.listening)await new Promise(r=>s.close(r));
 for(const id of installed.reverse()){const status=await manager.status();if(status.statuses.some(s=>s.manifest.id===id&&s.desiredEnabled))await manager.setEnabled(id,false,status.token);const plan=await manager.plan(id);await manager.uninstall(id,{token:plan.token,data:'keep'});}
}
