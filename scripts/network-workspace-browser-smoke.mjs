import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:43127',root=process.env.LIFEOS_PLUGIN_HOME,id='network.diagnostics';
assert.ok(root&&process.argv[2]);
const manager=new FilesystemSupervisor(root,undefined,undefined,500);
const stage=(name)=>console.log('Network workspace stage: '+name);
// Supported desktop visual scope. Historical mobile evidence stays in Git.
const visualWidths=[1440];
stage('install fixture');
await manager.install(await readFile(process.argv[2]));
await manager.setEnabled(id,true,(await manager.status()).token);
stage('launch Chromium');
const browser=await chromium.launch({headless:true,timeout:30000});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(30000);
 stage('open workspace');
 await page.goto(base+'/apps/'+id);
 await page.getByRole('radio',{name:'浅色主题'}).check();await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 const workspace=page.getByRole('region',{name:'网络诊断工作区'});
 const frame=page.locator('iframe[title="网络诊断中心 应用页面"]');
 await workspace.getByRole('button',{name:'实时诊断',exact:true}).waitFor();
 const region=page.getByRole('region',{name:'网络诊断',exact:true});
 const start=region.getByRole('button',{name:'开始检测',exact:true});
 await start.waitFor();
 assert.equal(await frame.count(),0);
 stage('preview and cancel');
 // Preview is a real host request, with no network collection before confirmation.
 await start.click();
 const confirm=region.getByRole('button',{name:'确认执行',exact:true});
 await confirm.waitFor();
 await region.getByRole('button',{name:'取消',exact:true}).click();
 assert.equal(await confirm.count(),0);
 const preview=page.waitForResponse(r=>r.url()===base+'/api/network-task'&&r.request().method()==='POST'&&r.status()===201);
 await start.click();
 const plan=await (await preview).json();
 assert.deepEqual(plan.request,{kind:'basic'});assert.equal(plan.state,'preview');assert.equal(plan.events.length,0);
 await confirm.waitFor();
 stage('confirm real runner');
 // Real runner collection, no proxy/third-party remote probe consent.
 // Chromium's application already consumes the POST response body. Reading
 // it again via Playwright/CDP has intermittently hung after response headers.
 // Assert the actual confirmed request and status, the application's own
 // successful response consumption, and the authoritative exact-ID receipt.
 const receiptUrl=base+'/api/network-task?id='+plan.id;
 const observed=[];
 let replied=false;
 page.on('request',request=>{
  if(request.method()==='GET'&&request.url()===receiptUrl)observed.push(replied?'after':'before');
 });
 const run=page.waitForResponse(r=>r.url()===base+'/api/network-task'&&r.request().method()==='POST'&&r.request().postDataJSON().action==='run',{timeout:180000}).then(response=>{replied=true;return response;});
 await confirm.click();const response=await run;
 assert.deepEqual(response.request().postDataJSON(),{action:'run',id:plan.id,confirm:plan.id});
 assert.equal(response.status(),200,'network runner rejected');
 stage('runner response headers received');
 await region.getByRole('heading',{name:'网络观测拓扑',exact:true}).waitFor({timeout:30000});
 // start is enabled only after the run POST has been consumed and the
 // matching terminal receipt is healthy. A failed POST must not be hidden.
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent?.trim()==='开始检测'&&!b.disabled),undefined,{timeout:30000});
 assert.equal(await region.getByText('执行响应未确认；请查看真实任务收据，不要重复提交。',{exact:true}).count(),0);
 assert.deepEqual(observed,['after'],'read the authoritative receipt once, after the run response');
 stage('runner response received');
 const persisted=await page.request.get(base+'/api/network-task?id='+plan.id,{timeout:15000});
 assert.equal(persisted.status(),200);
 const receipt=await persisted.json();
 assert.equal(receipt.id,plan.id);assert.deepEqual(receipt.request,{kind:'basic'});assert.equal(receipt.revision,plan.revision);
 assert.ok(['completed','partial'].includes(receipt.state));assert.ok(receipt.result?.report?.interfaces?.length>0);
 assert.equal((await stat(join(root,'.kernel-network',plan.id+'.json'))).mode&0o077,0);
 stage('real visual report and details');
 await region.getByRole('heading',{name:'IPv4 / IPv6 连通性'}).waitFor();
 await region.getByRole('button',{name:'执行主机',exact:false}).click();
 const drawer=region.getByRole('dialog',{name:'网络节点详情'});
 await drawer.waitFor();await drawer.getByRole('button',{name:'关闭',exact:true}).click();await drawer.waitFor({state:'hidden'});
 stage('desktop layout and receipt');
 for(const width of visualWidths){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const title=page.locator('.app-workspace .topbar strong');
  assert.equal(await title.textContent(),'网络诊断中心');
  assert.ok(await title.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'workspace title must remain readable');
 }
 stage('reload and disable gate');
 await page.setViewportSize({width:1440,height:900});
 await page.reload();await workspace.getByRole('button',{name:'实时诊断',exact:true}).click();
 await region.getByRole('heading',{name:'网络观测拓扑',exact:true}).waitFor();
 // Visual-only deterministic fixture. Real host task and persisted receipt were asserted above.
 // The fixture is intercepted exclusively in this isolated browser page; no writes, no real IPs in artifacts.
 stage('fixture-only visual coverage');
 const resultTabs=region.getByRole('group',{name:'结果视图'});
 await resultTabs.getByRole('button',{name:'地区与 ASN'}).click();
 await region.getByText('暂无 ASN 归属收据。',{exact:true}).waitFor();
 await region.getByText('暂无地区探针收据。路由检测中可明确授权 Globalping；测量可能公开。',{exact:true}).waitFor();
 await resultTabs.getByRole('button',{name:'连接总览'}).click();
 const extraRequests=[];
 page.on('request',r=>{if(r.method()!=='GET'||!r.url().startsWith(base+'/'))extraRequests.push({method:r.method(),origin:new URL(r.url()).origin});});
 const ok=(value,elapsedMs=12)=>({status:'ok',value,elapsedMs});
 const unavailable={status:'unavailable',reason:'FIXTURE_UNOBSERVED',elapsedMs:0};
 const failed={status:'failed',reason:'FIXTURE_TIMEOUT',elapsedMs:40};
 const family=(family)=>({family,gateway:ok([{family,gateway:family===4?'192.0.2.1':'2001:db8::1',interface:'fixture0'}]),dns:ok([family===4?'192.0.2.8':'2001:db8::8'],family===4?18:36),comparisonDns:unavailable,tls:family===4?ok({address:'192.0.2.8'},62):failed});
 const hop=(ttl,ip,averageMs,loss)=>({ttl,ip,sent:3,loss,averageMs,bestMs:averageMs,worstMs:averageMs,stdevMs:averageMs===null?null:0});
 const q=(label,totalMs)=>({label,mode:'head',result:ok({httpStatus:200,connectMs:20,tlsMs:40,totalMs})});
 const quality=[q('IPv4 直连',86),q('HTTP 代理',154),{label:'IPv6 直连',mode:'head',result:failed}];
 const report={checkedAt:'2026-01-01T00:00:00Z',platform:'隔离测试样本',target:'example.invalid',interfaces:[{name:'fixture0',family:4,address:'192.0.2.2',cidr:'192.0.2.2/24',internal:false}],dnsServers:['192.0.2.1'],comparisonServer:null,families:[family(4),family(6)],proxyVariables:[],proxy:{connect:unavailable,tls:unavailable},quality,series:[{target:'example.invalid',path:'IPv4 直连',samples:[],summary:{attempted:2,successful:2,failed:0,unavailable:0,successRate:100,minMs:80,medianMs:86,maxMs:92,spreadMs:12}},{target:'example.invalid',path:'HTTP 代理',samples:[],summary:{attempted:2,successful:0,failed:1,unavailable:1,successRate:0,minMs:null,medianMs:null,maxMs:null,spreadMs:null}},{target:'another.invalid',path:'IPv4 直连',samples:[],summary:{attempted:2,successful:1,failed:0,unavailable:1,successRate:100,minMs:42,medianMs:42,maxMs:42,spreadMs:0}}],traces:[{tool:'mtr',family:4,target:'192.0.2.8',result:ok({destination:'replied',hops:[hop(1,'192.0.2.1',2,0),hop(2,null,null,null),hop(3,'198.51.100.1',70,33.3),hop(4,'192.0.2.8',86,0)]})}]};
 const events=[{stage:'local',state:'running',at:'2026-01-01T00:00:00Z'},{stage:'local',state:'completed',at:'2026-01-01T00:00:00.100Z'},{stage:'egress',state:'completed',at:'2026-01-01T00:00:00.200Z'},{stage:'trace',state:'completed',at:'2026-01-01T00:00:01Z'}];
 // Documentary addresses and private ASN numbers are fictional UI coverage only.
 const remoteHop=(index,ip,asn,rtts)=>({index,ip,asn,rtts,stats:null});
 report.globalping={type:'traceroute',target:'192.0.2.8',locations:[{country:'HK',limit:1},{country:'SG',limit:1},{country:'JP',limit:1}],id:'fixture-only',expected:3,state:'partial',reason:'FIXTURE_INCOMPLETE',probes:[
  {country:'HK',city:'Fixture HK',network:'Fixture network',asn:64512,status:'finished',failureSource:null,address:'192.0.2.8',stats:null,hops:[remoteHop(1,'192.0.2.1',[64512],[0,2]),remoteHop(2,null,[],[]),remoteHop(3,'192.0.2.8',[64513,64514],[40,44])]},
  {country:'SG',city:'Fixture SG',network:'Fixture network',asn:null,status:'offline',failureSource:null,address:null,stats:null,hops:[]}
 ]};
 report.asn={checkedAt:report.checkedAt,lookupEnabled:false,eligible:0,queried:0,lookups:[],paths:[{label:'mtr IPv4',target:'192.0.2.8',hops:[{hop:1,ip:'192.0.2.1',asns:[],source:'unconfirmed',networks:[]}],recognized:[],commercialGrade:'unconfirmed',returnPath:'unconfirmed'},{label:'Globalping HK Fixture HK',target:'192.0.2.8',hops:[{hop:1,ip:'192.0.2.1',asns:[64512],source:'Globalping',networks:[]},{hop:2,ip:null,asns:[],source:'unconfirmed',networks:[]},{hop:3,ip:'192.0.2.8',asns:[64513,64514],source:'Globalping',networks:[]}],recognized:[],commercialGrade:'unconfirmed',returnPath:'unconfirmed'}]};
 let fixture={...receipt,events,result:{request:receipt.request,state:'completed',events,report}};
 const refreshReceipt=()=>page.getByRole('button',{name:'重新读取任务收据',exact:true}).click();
 await page.route(receiptUrl,route=>route.fulfill({json:fixture}));
 await refreshReceipt();
 await region.getByText('隔离测试样本',{exact:true}).first().waitFor();
 await resultTabs.getByRole('button',{name:'代理与多目标'}).click();
 await region.getByRole('heading',{name:'多目标检测矩阵'}).waitFor();
 const sample=region.getByRole('button',{name:'example.invalid IPv4 直连 采样详情'});
 await region.getByText('无记录',{exact:true}).waitFor();
 assert.equal(await region.getByRole('region',{name:'多目标检测矩阵滚动区域'}).getAttribute('tabindex'),'0');await region.getByText('0 成功 · 1 失败 · 1 未确认',{exact:true}).waitFor();
 await sample.click();await drawer.getByRole('heading',{name:'example.invalid / IPv4 直连'}).waitFor();
 await drawer.getByText('中位 (ms)',{exact:true}).waitFor();await drawer.getByRole('button',{name:'关闭'}).click();
 await resultTabs.getByRole('button',{name:'路由追踪'}).click();
 await region.getByRole('img',{name:'逐跳平均 RTT 折线图，缺失值断开'}).waitFor();
 assert.equal(await region.getByRole('img',{name:'逐跳平均 RTT 折线图，缺失值断开'}).locator('circle').count(),3);
 assert.equal(await resultTabs.getByRole('button',{name:'路由追踪'}).getAttribute('aria-pressed'),'true');
 const hopButton=region.getByRole('button',{name:/TTL 2/});await hopButton.click();await drawer.waitFor();await drawer.getByRole('heading',{name:'第 2 跳 · 未回应'}).waitFor();await drawer.getByText('平均 RTT',{exact:true}).waitFor();assert.ok(await drawer.getByText('未确认',{exact:true}).count()>0);await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 await region.getByRole('button',{name:'第 3 跳丢包 33.3%'}).click();await drawer.getByRole('heading',{name:'第 3 跳 · 198.51.100.1'}).waitFor();await drawer.getByRole('button',{name:'关闭'}).click();
 await resultTabs.getByRole('button',{name:'地区与 ASN'}).click();
 const gp=region.getByRole('region',{name:'Globalping 地区探针'});
 await gp.getByText('已返回 2 / 3 · 采集返回 1',{exact:true}).waitFor();
 await gp.getByText('离线',{exact:true}).waitFor();
 const remoteRows=gp.getByRole('region',{name:/Fixture HK.*逐跳样本/});
 await remoteRows.getByText('1.0 ms',{exact:true}).waitFor();
 await remoteRows.getByText('42.0 ms',{exact:true}).waitFor();
 const missing=remoteRows.getByRole('row').filter({hasText:'2 · 未回应'});
 await missing.getByText('未确认',{exact:true}).last().waitFor();
 await gp.getByRole('button',{name:'探针详情',exact:true}).first().click();await drawer.getByRole('heading',{name:/地区探针 · 香港/}).waitFor();await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 const asn=region.getByRole('region',{name:'ASN 逐跳归属证据'});
 await asn.getByText('RIPEstat 未授权 · 查询 0 / 0',{exact:true}).waitFor();
 await asn.getByRole('button',{name:/TTL 3 AS64513 \/ AS64514/}).click();
 await drawer.getByRole('heading',{name:'Globalping HK Fixture HK · 第 3 跳归属'}).waitFor();
 await drawer.getByText('ASN 列表',{exact:true}).waitFor();await drawer.getByRole('button',{name:'关闭',exact:true}).click();
 const visualDir=process.env.LIFEOS_VISUAL_DIR;
 if(visualDir)await mkdir(visualDir,{recursive:true});
 for(const width of visualWidths){
  await page.setViewportSize({width,height:900});
  for(const theme of ['light']){
   await page.getByRole('radio',{name:theme==='dark'?'深色主题':'浅色主题'}).check();
   await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
   for(const [view,label] of [['overview','连接总览'],['quality','代理与多目标'],['route','路由追踪'],['region','地区与 ASN']]){
    await resultTabs.getByRole('button',{name:label,exact:true}).click();
    try{
    if(view==='route'){
     const chart=region.getByRole('img',{name:'逐跳平均 RTT 折线图，缺失值断开'});
     await chart.waitFor();
     await page.waitForFunction(()=>{const svg=document.querySelector('svg[aria-label="逐跳平均 RTT 折线图，缺失值断开"]');return svg&&Math.abs(svg.getBoundingClientRect().width-Number(svg.getAttribute('viewBox').split(' ')[2]))<2;});
     const aligned=await page.evaluate(()=>{
      const region=document.querySelector('[aria-label="逐跳图表滚动区域"]');
      if(!region)return false;
      const center=e=>{const r=e.getBoundingClientRect();return r.left+r.width/2;};
      return [...region.querySelectorAll('[data-hop]')].every(node=>{
       const ttl=node.getAttribute('data-hop'),axis=region.querySelector('[data-axis-hop="'+ttl+'"]'),loss=region.querySelector('[data-loss-hop="'+ttl+'"]'),dot=region.querySelector('[data-rtt-hop="'+ttl+'"]');
       return axis&&loss&&Math.abs(center(node)-center(axis))<2&&Math.abs(center(node)-center(loss))<2&&(!dot||Math.abs(center(node)-center(dot))<2);
      });
     });
     assert.ok(aligned,'route node/axis/loss pixel alignment '+width+' '+theme);
     const scroll=region.getByRole('region',{name:'逐跳图表滚动区域'});
     assert.equal(await scroll.getAttribute('tabindex'),'0');
     if(width<=390){
      await region.getByText('横向滚动查看全部 4 跳 · 路径与图表同步',{exact:true}).waitFor();
      await scroll.evaluate(e=>{e.scrollLeft=e.scrollWidth;});
      assert.ok(await scroll.evaluate(e=>e.scrollLeft>0),'narrow route must scroll');
      await scroll.evaluate(e=>{e.scrollLeft=0;});
     }
     assert.equal(await scroll.locator('[data-missing=true]').count(),1);
     assert.equal(await scroll.locator('[data-zero=true]').count(),2);
    }
    if(view==='region'){
     assert.equal(await gp.locator('dd').filter({hasText:'42.0 ms'}).evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');
     if(width<=390){
      await gp.getByText('横向滚动查看 ASN、样本数与 RTT',{exact:true}).waitFor();
      await asn.getByText('横向滚动查看全部 3 跳',{exact:true}).waitFor();
      for(const scroll of [remoteRows,asn.getByRole('region',{name:'Globalping HK Fixture HK ASN 路径',exact:true})]){
       await scroll.evaluate(e=>{e.scrollLeft=e.scrollWidth;});
       assert.ok(await scroll.evaluate(e=>e.scrollLeft>0),'region evidence horizontal scrolling '+width+' '+theme);
       await scroll.evaluate(e=>{e.scrollLeft=0;});
      }
     }
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'visual fixture overflow '+width+' '+theme+' '+view);
    await page.evaluate(()=>window.scrollTo(0,0));
    if(width>=1280){const tabs=await resultTabs.boundingBox();const bottom=tabs?tabs.y+tabs.height:null;console.log('Network result tabs bottom (px): '+width+' '+theme+' '+view+' '+bottom);assert.ok(bottom!==null&&bottom<480,'result tabs below desktop first-screen budget '+width+' '+theme+' '+view+' (bottom='+bottom+')');}
    if(visualDir)await page.screenshot({path:join(visualDir,'network-fixture-'+width+'-'+theme+'-'+view+'.png'),fullPage:true,animations:'disabled'});
    }catch(error){
     // Only archive the intercepted, fictional result; never capture the real task receipt.
     if(visualDir&&await region.getByText('隔离测试样本',{exact:true}).first().isVisible()){
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:join(visualDir,'network-failure-'+width+'-'+theme+'-'+view+'.png'),fullPage:true,animations:'disabled'}).catch(()=>{});
     }
     throw error;
    }
   }
  }
 }
 stage('fixture-only RIPEstat positive evidence');
 // Distinct isolated UI receipt. Documentation addresses/private ASNs are
 // intentionally fictional; no real RIPEstat request or mutation is made.
 const authorizedRequest={kind:'route',tool:'mtr',family:4,remote:true,asn:true};
 const lookupRows=[{ip:'198.51.100.1',result:ok({prefix:'198.51.100.0/24',asns:[64520,64521]},18)},{ip:'192.0.2.8',result:failed}];
 const localPath={...report.asn.paths[0],hops:[
  {hop:1,ip:'192.0.2.1',asns:[],source:'unconfirmed',networks:[]},
  {hop:2,ip:null,asns:[],source:'unconfirmed',networks:[]},
  {hop:3,ip:'198.51.100.1',asns:[64520,64521],source:'RIPEstat',networks:[]},
  {hop:4,ip:'192.0.2.8',asns:[],source:'unconfirmed',networks:[]}
 ]};
 const authorizedReport={...report,asn:{...report.asn,lookupEnabled:true,eligible:2,queried:2,lookups:lookupRows,paths:[localPath,...report.asn.paths.slice(1)]}};
 fixture={...fixture,request:authorizedRequest,result:{...fixture.result,request:authorizedRequest,report:authorizedReport}};
 await refreshReceipt();
 await page.setViewportSize({width:1440,height:900});
 await resultTabs.getByRole('button',{name:'地区与 ASN'}).click();
 await asn.getByText('RIPEstat 已授权 · 查询 2 / 2',{exact:true}).waitFor();
 const localAsn=asn.getByRole('region',{name:'mtr IPv4 ASN 路径',exact:true});
 const positive=localAsn.getByRole('button',{name:/TTL 3 AS64520 \/ AS64521/});
 await positive.getByText('RIPEstat 起源 ASN',{exact:true}).waitFor();
 await positive.click();
 await drawer.getByRole('heading',{name:'mtr IPv4 · 第 3 跳归属',exact:true}).waitFor();
 await drawer.getByText('地址前缀',{exact:true}).waitFor();
 await drawer.getByText('198.51.100.0/24',{exact:true}).waitFor();
 await drawer.getByText('RIPEstat',{exact:true}).waitFor();
 for(const value of ['64520','64521'])assert.equal(await drawer.getByText(value,{exact:true}).count(),2);
 if(visualDir)await page.screenshot({path:join(visualDir,'network-fixture-ripestat-positive-detail.png'),fullPage:true,animations:'disabled'});
 await drawer.getByRole('button',{name:'关闭',exact:true}).click();
 const unsuccessful=localAsn.getByRole('button',{name:/TTL 4 未确认/});
 await unsuccessful.click();
 await drawer.getByRole('heading',{name:'mtr IPv4 · 第 4 跳归属',exact:true}).waitFor();
 await drawer.getByText('FIXTURE_TIMEOUT',{exact:true}).waitFor();
 assert.equal(await drawer.getByText('地址前缀',{exact:true}).count(),0);
 await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 await localAsn.getByRole('button',{name:/TTL 2 未确认/}).click();
 await drawer.getByRole('heading',{name:'mtr IPv4 · 第 2 跳归属',exact:true}).waitFor();
 assert.equal(await drawer.getByText('地址前缀',{exact:true}).count(),0);
 await drawer.getByRole('button',{name:'关闭',exact:true}).click();
 console.log('Network RIPEstat fixture: consent, matched origin prefix, multiple ASN, failed lookup and unanswered hop passed.');
 assert.deepEqual(extraRequests,[],'regional and ASN result rendering must not initiate extra network requests or mutations');
 await page.unroute(receiptUrl); // Restore authoritative read before disable.
 await manager.setEnabled(id,false,(await manager.status()).token);
 await page.reload();
 await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor({timeout:15000});
 assert.equal(await region.count(),0);
 assert.ok(!(await page.request.get(base+'/api/network-task?id='+plan.id)).ok());
 console.log('Network native workspace: real preview, cancel preview, confirmed runner probe, private receipt recovery, desktop and disable gate passed.');
}finally{
 stage('close Chromium');
 await browser.close();
 stage('uninstall fixture');
 const status=await manager.status();if(status.statuses.some(s=>s.manifest.id===id&&s.desiredEnabled))await manager.setEnabled(id,false,status.token);
 const plan=await manager.plan(id);await manager.uninstall(id,{token:plan.token,data:'keep'});
}
