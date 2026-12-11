import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {readFile,mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
import {authInstance,createPool,repositoryDatabase,checkRuntime} from '../webdeck/auth.mjs';
import {createWebDeckHandler} from '../webdeck/http.mjs';
import {loadWebDeckAssets} from '../webdeck/assets.mjs';
import {createShellHttps} from '../../scripts/webdeck-shell-https.mjs';
import {FilesystemSupervisor} from '../../src/supervisor/filesystem.ts';
import {webdeckEnabled} from '../../src/modules/webdeck-entry.ts';
const env=process.env,deck='https://deck.webdeck.test:3443',parent='https://lifeos.webdeck.test:3444',evil='https://other.webdeck.test:3445';
const key=await readFile(env.WEBDECK_TLS_KEY),cert=await readFile(env.WEBDECK_TLS_CERT);
const authPool=createPool(env.WEBDECK_AUTH_DATABASE_URL,true),business=createPool(env.WEBDECK_DATABASE_URL);
const root=await mkdtemp(join(tmpdir(),'lifeos-embed-'));const store=join(root,'store');
const runtimeEnv={...env,LIFEOS_PLUGIN_HOME:store,LIFEOS_DATA_DIR:root,LIFEOS_RUNTIME_HOME:join(root,'runs'),LIFEOS_APPROVAL_HOME:join(root,'approvals'),LIFEOS_MANAGED_HOME:join(root,'managed'),LIFEOS_SHELL_PORT:'3000',LIFEOS_WEBDECK_ORIGIN:deck,LIFEOS_WEBDECK_PARENT_ORIGIN:parent,LIFEOS_WEBDECK_MANAGED:'1',WEBDECK_ORIGIN:deck,WEBDECK_PORT:'3443',WEBDECK_BIND:'127.0.0.1',WEBDECK_EMBED_PARENT_ORIGIN:parent,WEBDECK_AUTH_SECRET:'webdeck-isolated-fixture-only-0123456789abcdef'};
const fixture=join(root,'webdeck.lifeos-plugin');
const pack=spawnSync(process.execPath,['--experimental-strip-types','scripts/plugin-package.ts','pack','plugins/webdeck/host-package',fixture],{encoding:'utf8',env:runtimeEnv});assert.equal(pack.status,0,pack.stderr);
const shell=spawn(process.execPath,['scripts/lifeos.mjs','start'],{env:runtimeEnv,stdio:'inherit'});
let browser,service,gateway,attacker;
const listen=(s,port)=>new Promise((resolve,reject)=>{s.once('error',reject);s.listen(port,'127.0.0.1',resolve);});
try{
 await checkRuntime(authPool,'webdeck_auth_runtime');await checkRuntime(business,'webdeck_runtime');
 // Actual launcher-owned HTTPS service is started through the manager below.
 gateway=createShellHttps({origin:parent,deckOrigin:deck,port:3000,key,cert});await listen(gateway,3444);
 attacker=createServer({key,cert},(req,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<iframe title="untrusted" src="'+deck+'/embed"></iframe>');});await listen(attacker,3445);
 for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:3000/api/plugins')).ok)break;}catch{}if(i===99)throw Error('LifeOS readiness timeout');await new Promise(r=>setTimeout(r,300));}
 browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP *.webdeck.test 127.0.0.1','--no-proxy-server']});
 const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}});
 const manager=await context.newPage();await manager.goto(parent+'/plugins');await manager.getByText('页面服务就绪',{exact:true}).waitFor();
 const shellBase='http://127.0.0.1:3000';
 const serviceAction=(action,body={id:'webdeck.bookmarks'},origin=shellBase)=>fetch(shellBase+'/api/plugins?action=webdeck-'+action,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await serviceAction('start')).status,409);
 assert.equal((await serviceAction('start',{id:'webdeck.bookmarks',command:'bad'})).status,400);
 assert.equal((await serviceAction('start',{id:'webdeck.bookmarks'},'https://evil.invalid')).status,403);
 await manager.locator('input[type=file]').setInputFiles(fixture);await manager.getByRole('button',{name:'检查安装包',exact:true}).click();await manager.getByRole('button',{name:'确认安装文件',exact:true}).click();
 const row=manager.getByRole('row').filter({hasText:'webdeck.bookmarks'});await row.getByText('已停用',{exact:true}).waitFor();await row.getByRole('button',{name:'启用',exact:true}).click();
 await manager.getByRole('button',{name:'启动网页收藏服务',exact:true}).click();
 await manager.getByText('服务运行中',{exact:true}).waitFor({timeout:30000});
 const p=await context.newPage();await p.goto(parent);await p.getByRole('link',{name:'网页收藏',exact:true}).click();
 const iframe=p.locator('iframe[title="WebDeck 收藏桌面"]'),frame=p.frameLocator('iframe[title="WebDeck 收藏桌面"]');await iframe.waitFor();assert.equal(await iframe.getAttribute('src'),deck+'/embed');
 await frame.getByLabel('邮箱').fill('second@example.invalid');await frame.getByLabel('密码').fill('fixture-Long-password-2026');await frame.getByRole('button',{name:'登录',exact:true}).click();await frame.getByRole('heading',{name:'网页收藏',exact:true}).waitFor();
 await frame.getByRole('button',{name:'学习',exact:true}).click();await frame.getByRole('group',{name:'英语 快捷入口'}).waitFor();
 // Cookie remains host-only and secure, not visible to LifeOS or other siblings.
 const cookies=await context.cookies(deck);assert.ok(cookies.some(c=>c.httpOnly&&c.secure&&c.sameSite==='Lax'&&c.domain==='deck.webdeck.test'));assert.equal((await context.cookies(parent)).filter(c=>c.name.includes('webdeck')).length,0);
 assert.equal(await iframe.evaluate(el=>{try{return !!el.contentDocument?.body;}catch{return false;}}),false);
 const bounds=await iframe.boundingBox();assert.ok(bounds&&bounds.width>1000&&bounds.height>650);
 await mkdir('services/webdeck-ui/evidence',{recursive:true});await p.screenshot({path:'services/webdeck-ui/evidence/embedded-lifeos.png'});
 // Two LifeOS pages use the same authenticated database; no independent entry.
 assert.equal(await p.getByRole('link',{name:'独立打开'}).count(),0);
 const second=await context.newPage();await second.goto(parent+'/apps/webdeck.bookmarks');
 const secondFrame=second.frameLocator('iframe[title="WebDeck 收藏桌面"]');await secondFrame.getByRole('heading',{name:'网页收藏',exact:true}).waitFor();
 await frame.getByRole('button',{name:'编辑桌面'}).click();await frame.getByRole('button',{name:/新建桌面/}).click();await frame.getByLabel('名称').fill('内嵌验收');await frame.getByRole('button',{name:'保存',exact:true}).click();await frame.getByRole('button',{name:'内嵌验收',exact:true}).waitFor();
 await secondFrame.getByRole('button',{name:'同步',exact:true}).click();await secondFrame.getByRole('button',{name:'内嵌验收',exact:true}).waitFor();
 // CSP denies an untrusted same-site sibling despite browser SameSite cookies.
 const bad=await context.newPage();const blocked=bad.waitForEvent('console',{predicate:m=>/frame-ancestors|Refused to frame/i.test(m.text()),timeout:10000});await bad.goto(evil);await blocked;
 assert.equal(await bad.frameLocator('iframe').getByRole('heading',{name:'网页收藏',exact:true}).count(),0);
 const directPage=await context.newPage();const rootResponse=await directPage.goto(deck);assert.equal(rootResponse.status(),403);assert.equal(rootResponse.headers()['x-frame-options'],'DENY');
 assert.equal(await directPage.evaluate(async()=> (await fetch('/embed')).status),403);
 // Reject sibling requests before forwarding to existing local HTTP shell.
 const rejected=bad.waitForResponse(r=>r.url()===parent+'/api/plugins');await bad.evaluate(async url=>{await fetch(url,{mode:'no-cors'});},parent+'/api/plugins');assert.equal((await rejected).status(),403);
 await row.getByRole('button',{name:'停用',exact:true}).click();await iframe.waitFor({state:'detached'});await p.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();
 await second.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();
 assert.equal(await directPage.evaluate(async()=> (await fetch('/api/webdeck/workspace')).status),403);
 assert.equal(await directPage.evaluate(async()=> (await fetch('/app.js')).status),403);
 await manager.getByRole('button',{name:'停止网页收藏服务',exact:true}).click();await manager.getByText('服务已停止',{exact:true}).waitFor({timeout:15000});
 await assert.rejects(fetch('https://127.0.0.1:3443/')); // the actual listener closed
 await row.getByRole('button',{name:'启用',exact:true}).click();await manager.getByRole('button',{name:'启动网页收藏服务',exact:true}).click();await manager.getByText('服务运行中',{exact:true}).waitFor({timeout:30000});
 await second.reload();await secondFrame.getByRole('heading',{name:'网页收藏',exact:true}).waitFor();await secondFrame.getByRole('button',{name:'内嵌验收',exact:true}).waitFor();
 await manager.getByRole('button',{name:'停止网页收藏服务',exact:true}).click();await manager.getByText('服务已停止',{exact:true}).waitFor({timeout:15000});
 const occupied=createServer({key,cert},(req,res)=>res.end('independent fixture'));
 await listen(occupied,3443);
 try{
  await manager.getByRole('button',{name:'启动网页收藏服务',exact:true}).click();await manager.getByText('服务启动或运行失败',{exact:true}).waitFor({timeout:30000});
  assert.equal(await (await fetch('https://127.0.0.1:3443/')).text(),'independent fixture');
  await serviceAction('stop');assert.equal(await (await fetch('https://127.0.0.1:3443/')).text(),'independent fixture');
 }finally{await new Promise(r=>occupied.close(r));}
 console.log('Actual managed WebDeck start, stop, restart, persisted data and independent listener protection passed');
 console.log('Real LifeOS HTTPS shell + cross-origin same-site embedded WebDeck: login, host-only cookie, iframe CRUD, two host pages sync, direct entry denied, untrusted framing denied, disabled API/assets denied');

 // Integrated native UI candidate: same real Next shell, existing PG data, no WebDeck listener.
 console.log('Native migration: closing legacy HTTPS fixture connections');
 await new Promise((ok,fail)=>{
  const timer=setTimeout(()=>fail(Error('legacy HTTPS fixture close timeout')),10000);
  gateway.close(e=>{clearTimeout(timer);e?fail(e):ok();});
  gateway.closeAllConnections();
 });
 console.log('Native migration: legacy HTTPS fixture closed');
 const supervisor=new FilesystemSupervisor(store,undefined,undefined,500);
 const nativeHandler=createWebDeckHandler({baseURL:parent,auth:authInstance({baseURL:parent,secret:runtimeEnv.WEBDECK_AUTH_SECRET,database:authPool,nativeHost:true}),db:repositoryDatabase(business),assets:await loadWebDeckAssets(),nativeHost:true,hostActivation:async()=>webdeckEnabled(await supervisor.status())});
 gateway=createShellHttps({origin:parent,deckOrigin:deck,port:3000,key,cert,nativeHandler});await listen(gateway,3444);
 console.log('Native migration: same-origin HTTPS fixture ready');
 // Old deck cookie must not authenticate on the new LifeOS origin.
 const native=await context.newPage();await native.goto(parent+'/apps/webdeck.bookmarks');
 const region=native.getByRole('region',{name:'网页收藏工作区'});await region.getByLabel('邮箱').waitFor({timeout:15000});console.log('Native migration: native login rendered');
 assert.equal(await region.locator('iframe').count(),0);
 assert.equal(await native.evaluate(async()=> (await fetch('/api/webdeck/workspace')).status),401);
 await region.getByLabel('邮箱').fill('second@example.invalid');await region.getByLabel('密码').fill('fixture-Long-password-2026');await region.getByRole('button',{name:'登录',exact:true}).click();
 await region.getByRole('button',{name:'内嵌验收',exact:true}).waitFor({timeout:15000});console.log('Native migration: existing workspace authenticated');
 assert.ok((await context.cookies(parent)).some(c=>c.name.includes('lifeos-webdeck')&&c.httpOnly&&c.secure&&c.sameSite==='Lax'&&c.domain==='lifeos.webdeck.test'));
 assert.equal(await region.locator('iframe').count(),0);
 assert.equal(await native.getByRole('navigation',{name:'已启用应用'}).getByRole('link',{name:'网页收藏',exact:true}).count(),1);
 await region.getByRole('button',{name:'编辑桌面'}).click();await region.getByRole('button',{name:/新建桌面/}).click();await region.getByLabel('名称').fill('原生宿主验收');await region.getByRole('button',{name:'保存',exact:true}).click();await region.getByRole('button',{name:'原生宿主验收',exact:true}).waitFor();
 await native.screenshot({path:'services/webdeck-ui/evidence/native-lifeos.png'});
 const native2=await context.newPage();await native2.goto(parent+'/apps/webdeck.bookmarks');await native2.getByRole('button',{name:'原生宿主验收',exact:true}).waitFor();
 assert.equal((await fetch(shellBase+'/api/webdeck/workspace')).status,404);
 const denied=bad.waitForResponse(r=>r.url()===parent+'/api/webdeck/workspace');await bad.evaluate(async url=>{await fetch(url,{mode:'no-cors'});},parent+'/api/webdeck/workspace');assert.equal((await denied).status(),403);
 await manager.reload();await row.getByText('已启用',{exact:true}).waitFor();
 await row.getByRole('button',{name:'停用',exact:true}).click();await native.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();
 assert.equal(await native.evaluate(async()=> (await fetch('/api/webdeck/workspace')).status),403);
 await row.getByRole('button',{name:'卸载',exact:true}).click();await manager.getByRole('button',{name:'下一步',exact:true}).click();await manager.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();await row.waitFor({state:'detached'});
 assert.equal(await native.evaluate(async()=> (await fetch('/api/webdeck/workspace')).status),403);
 await manager.locator('input[type=file]').setInputFiles(fixture);await manager.getByRole('button',{name:'检查安装包',exact:true}).click();await manager.getByRole('button',{name:'确认安装文件',exact:true}).click();
 await row.getByText('已停用',{exact:true}).waitFor();await row.getByRole('button',{name:'启用',exact:true}).click();
 await native.reload();await native.getByRole('button',{name:'原生宿主验收',exact:true}).waitFor();
 console.log('Native LifeOS browser: real same-origin HTTPS login, existing PG data, native React mount, no iframe, two pages, sibling rejection, disable and keep-data reinstall passed');
}finally{await browser?.close();for(const s of [attacker,gateway,service])if(s)await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('fixture teardown timeout')),10000);s.close(e=>{clearTimeout(timer);e?fail(e):ok();});s.closeAllConnections();});shell.kill('SIGTERM');await new Promise(r=>{if(shell.exitCode!==null||shell.signalCode!==null)r();else shell.once('exit',r);});await Promise.allSettled([authPool.end(),business.end()]);await rm(root,{recursive:true,force:true});}

await import('./native-launcher-smoke.mjs');
