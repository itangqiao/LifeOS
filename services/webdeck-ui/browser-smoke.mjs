import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {authInstance,createPool,repositoryDatabase,checkRuntime} from '../webdeck/auth.mjs';
import {createWebDeckHandler} from '../webdeck/http.mjs';
import {loadWebDeckAssets} from '../webdeck/assets.mjs';
const env=process.env,authPool=createPool(env.WEBDECK_AUTH_DATABASE_URL,true),business=createPool(env.WEBDECK_DATABASE_URL);
await checkRuntime(authPool,'webdeck_auth_runtime');await checkRuntime(business,'webdeck_runtime');
let handler;const server=createServer({key:await readFile(env.WEBDECK_TLS_KEY),cert:await readFile(env.WEBDECK_TLS_CERT)},(req,res)=>handler(req,res));
await new Promise(r=>server.listen(0,'127.0.0.1',r));const baseURL='https://127.0.0.1:'+server.address().port,secret='webdeck-isolated-fixture-only-0123456789abcdef';
handler=createWebDeckHandler({baseURL,auth:authInstance({baseURL,secret,database:authPool}),db:repositoryDatabase(business),assets:await loadWebDeckAssets()});
const browser=await chromium.launch({headless:true});await mkdir('services/webdeck-ui/evidence',{recursive:true});
const evidence='services/webdeck-ui/evidence/';
try{
 // Self-signed fixture only. W1 Node fetch separately verifies TLS with NODE_EXTRA_CA_CERTS.
 const c1=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}}),c2=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:844},colorScheme:'dark'});
 const p=await c1.newPage(),q=await c2.newPage();const external=[],errors=[];
 for(const page of [p,q]){page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(baseURL+'/'))external.push(r.url());});page.on('pageerror',e=>errors.push(e.message));}
 const login=async page=>{await page.goto(baseURL);await page.getByLabel('邮箱').fill('second@example.invalid');await page.getByLabel('密码').fill('fixture-Long-password-2026');await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByRole('heading',{name:'网页收藏',exact:true}).waitFor();};
 const waitRev=async(page,n)=>page.locator('.status').filter({hasText:'v'+n}).waitFor();
 await login(p);await login(q);await waitRev(p,0);await waitRev(q,0);
 await p.getByRole('button',{name:'新建桌面',exact:true}).click();await p.getByLabel('名称').fill('工作');await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,1);
 await p.getByRole('button',{name:'新建文件夹',exact:true}).click();await p.getByLabel('名称').fill('本地工具');await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,2);
 for(const [name,url,version] of [['示例站点','https://example.invalid/',3],['第二站点','https://second.invalid/',4]]){await p.getByRole('button',{name:'添加网站',exact:true}).click();await p.getByLabel('名称').fill(name);await p.getByLabel('网址').fill(url);await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,version);}
 const order=()=>p.locator('[data-tile-id]').evaluateAll(es=>es.map(e=>e.getAttribute('data-tile-id')));
 const initial=await order();assert.equal(initial.length,3);const a=await p.getByRole('button',{name:'移动 示例站点'}).boundingBox(),b=await p.locator('[data-tile-id]').nth(2).boundingBox();assert.ok(a&&b);await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:15});await p.mouse.up();await waitRev(p,5);assert.notDeepEqual(await order(),initial);
 await p.getByRole('button',{name:'编辑 第二站点'}).click();await p.getByLabel('位置').selectOption({label:'本地工具'});await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,6);
 await q.getByRole('button',{name:'同步',exact:true}).click();await waitRev(q,6);
 await q.getByRole('button',{name:/本地工具.*文件夹/}).click();await q.getByRole('link',{name:/第二站点/}).waitFor();
 await q.getByLabel('搜索收藏').fill('示例');await q.getByRole('link',{name:/示例站点/}).waitFor();await q.getByLabel('搜索收藏').fill('');
 await p.getByRole('button',{name:'完成编辑'}).click();await p.screenshot({path:evidence+'desktop-light.png'});await q.screenshot({path:evidence+'mobile-dark.png'});
 for(const width of [320,390]){await q.setViewportSize({width,height:844});assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 await p.reload();await waitRev(p,6);await p.getByRole('link',{name:/示例站点/}).waitFor();
 await p.getByRole('button',{name:'退出',exact:true}).click();await p.getByRole('button',{name:'登录',exact:true}).waitFor();await q.getByRole('button',{name:'同步',exact:true}).click();await waitRev(q,6);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('W2 actual Chromium: login, board/folder/bookmark creation, drag, move, cross-session sync, search, reload, logout, mobile and zero external requests passed');
}finally{await browser.close();await new Promise(r=>server.close(r));await Promise.allSettled([authPool.end(),business.end()]);}
