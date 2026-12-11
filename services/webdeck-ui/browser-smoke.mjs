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
 // Real file upload, image encoding, DB sync and safe import/export.
 await p.getByRole('button',{name:'编辑桌面'}).click();
 await p.getByRole('button',{name:'编辑 示例站点'}).click();
 const png=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=96;c.height=96;const x=c.getContext('2d');x.fillStyle='#3675ba';x.fillRect(0,0,96,96);x.fillStyle='#fff';x.font='bold 46px sans-serif';x.fillText('W',20,64);return c.toDataURL('image/png').split(',')[1];});
 await p.getByLabel('自定义图标').setInputFiles({name:'icon.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await p.getByAltText('图标预览').waitFor();await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,7);
 await p.getByRole('button',{name:'桌面设置'}).click();
 const wallpaper=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=960;c.height=540;const x=c.getContext('2d');const g=x.createLinearGradient(0,0,960,540);g.addColorStop(0,'#25466a');g.addColorStop(1,'#855a6e');x.fillStyle=g;x.fillRect(0,0,960,540);return c.toDataURL('image/png').split(',')[1];});
 await p.getByLabel('桌面壁纸').setInputFiles({name:'wall.png',mimeType:'image/png',buffer:Buffer.from(wallpaper,'base64')});await p.getByAltText('壁纸预览').waitFor();await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,8);
 await q.getByRole('button',{name:'同步',exact:true}).click();await waitRev(q,8);assert.equal(await q.locator('.desktop.has-wallpaper').count(),1);assert.equal(await q.locator('.tile-link img[src^="data:image/"]').count(),1);assert.ok(await q.locator('.folder-preview .glyph').count()>0);
 const groups=[['英语',['词典','听力','阅读','写作','Anki','口语','语法','课程','笔记']],['本地服务',['NAS','PVE','1Panel','Docker','Router','Files','Monitor','Wiki','Git']],['影视媒体',['电影','音乐','纪录片','剧集','播客','字幕','片源','相册','视频']],['AI 工具',['Chat','Code','Models','API','Docs','Agent','Search','Lab','Tools']],['常用网站',['邮箱','日历','购物','地图','新闻','社区','银行','天气','云盘']],['个人资料',['学习','工作','便签','项目','文档','计划','账本','归档','相册']]];
 const item=(label,index)=>'<DT><A HREF="https://example.invalid/'+index+'">'+label+'</A>';
 const importHtml='<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p><DT><H3>学习</H3><DL><p>'+groups.map(([title,links],g)=>'<DT><H3>'+title+'</H3><DL><p>'+links.map((name,i)=>item(name,g*9+i)).join('')+'</DL><p>').join('')+['课程','GitHub','NAS','笔记','阅读','新闻','文档','日历','学习','工具','音乐','相册'].map((name,i)=>item(name,100+i)).join('')+'<DT><A HREF="javascript:alert(1)">危险链接</A></DL><p></DL><p>';
 await p.getByLabel('选择收藏导入文件').setInputFiles({name:'bookmarks.html',mimeType:'text/html',buffer:Buffer.from(importHtml)});await p.getByRole('region',{name:'导入预览'}).waitFor();assert.match(await p.getByRole('region',{name:'导入预览'}).innerText(),/66 个收藏/);await p.getByRole('button',{name:'确认导入'}).click();await waitRev(p,9);
 await p.getByRole('button',{name:'学习',exact:true}).click();await p.getByRole('button',{name:/英语.*文件夹/}).waitFor();assert.equal(await p.locator('.folder-preview .glyph').count(),54);assert.equal(await p.locator('.folder-preview').count(),6);assert.equal(await p.locator('[data-tile-id]').count(),18);
 for(const format of ['JSON','HTML']){const dl=p.waitForEvent('download');await p.getByRole('button',{name:'导出 '+format}).click();const file=await dl;assert.equal(file.suggestedFilename(),'webdeck-bookmarks.'+format.toLowerCase());const bytes=await readFile(await file.path());assert.ok(bytes.length>100);if(format==='JSON'){const json=JSON.parse(bytes.toString());assert.equal(json.format,'webdeck');assert.equal(json.workspace.boards.length,2);assert.ok(json.workspace.boards.some(b=>b.wallpaper));}else assert.match(bytes.toString(),/NETSCAPE-Bookmark-file-1/);}
 await p.getByRole('button',{name:'完成编辑'}).click();
 // Real mini-link click opens an independent tab. Intercept the explicitly
 // requested fixture navigation; the original page still makes zero external requests.
 const shortcuts=p.getByRole('group',{name:'英语 快捷入口'});
 assert.equal(await shortcuts.getByRole('link').count(),9);
 const mini=shortcuts.getByRole('link',{name:'打开 词典',exact:true});
 assert.equal(await mini.getAttribute('href'),'https://example.invalid/0');
 assert.equal(await mini.getAttribute('rel'),'noopener noreferrer');
 let opened=false;
 await c1.route('https://example.invalid/0',async route=>{opened=true;await route.fulfill({status:200,contentType:'text/plain',body:'fixture direct shortcut'});});
 const popupPromise=c1.waitForEvent('page');await mini.click();const popup=await popupPromise;
 await popup.waitForLoadState();assert.equal(await popup.locator('body').innerText(),'fixture direct shortcut');assert.ok(opened);await popup.close();await c1.unroute('https://example.invalid/0');
 await p.getByRole('button',{name:'英语 文件夹',exact:true}).click();await p.getByRole('link',{name:/词典/}).waitFor();await p.getByRole('button',{name:'上一级',exact:true}).click();
 await p.screenshot({path:evidence+'dense-folder.png'});
 await p.getByLabel('搜索范围').selectOption('web');await p.getByLabel('网页搜索').fill('fixture');await p.getByLabel('搜索范围').selectOption('local');await p.getByLabel('搜索收藏').waitFor();
 await p.getByRole('button',{name:'编辑桌面'}).click();await p.getByRole('button',{name:'桌面设置'}).click();
 await p.getByLabel('桌面壁纸').setInputFiles({name:'wall.png',mimeType:'image/png',buffer:Buffer.from(wallpaper,'base64')});await p.getByAltText('壁纸预览').waitFor();await p.getByRole('button',{name:'保存',exact:true}).click();await waitRev(p,10);await p.getByRole('button',{name:'完成编辑'}).click();await p.screenshot({path:evidence+'dense-wallpaper.png'});
 await p.setViewportSize({width:1280,height:900});await p.screenshot({path:evidence+'dense-wallpaper-1280.png'});await p.setViewportSize({width:1440,height:900});
 await p.getByRole('button',{name:'工作',exact:true}).click();await p.screenshot({path:evidence+'wallpaper-desktop.png'});
 await p.reload();await waitRev(p,10);await p.getByRole('link',{name:/示例站点/}).waitFor();assert.equal(await p.locator('.desktop.has-wallpaper').count(),1);
 await q.getByRole('button',{name:'同步',exact:true}).click();await waitRev(q,10);await q.screenshot({path:evidence+'wallpaper-mobile.png'});await q.getByRole('button',{name:'学习',exact:true}).click();await q.screenshot({path:evidence+'dense-wallpaper-mobile.png'});for(const width of [320,390]){await q.setViewportSize({width,height:844});assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}

 // Actual cross-folder drop, return to root, and keyboard resizing persisted in a second session.
 await p.getByRole('button',{name:'编辑桌面'}).click();
 const dragTo=async(handle,target)=>{const a=await handle.boundingBox(),b=await target.boundingBox();assert.ok(a&&b);await p.mouse.move(a.x+a.width/2,a.y+a.height/2);await p.mouse.down();await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:20});await p.mouse.up();};
 const source=p.getByRole('button',{name:'移动 示例站点',exact:true});const destination=p.locator('[data-drop-target]').filter({hasText:'拖入本地工具'});
 await dragTo(source,destination);await waitRev(p,11);
 await p.getByRole('button',{name:'本地工具 文件夹',exact:true}).click();
 await p.getByRole('button',{name:'移动 示例站点',exact:true}).waitFor();
 await dragTo(p.getByRole('button',{name:'移动 示例站点',exact:true}),p.locator('[data-drop-target="root"]'));await waitRev(p,12);
 await p.getByRole('button',{name:'上一级',exact:true}).click();
 const size=p.getByRole('button',{name:'调整尺寸 示例站点',exact:true});await size.focus();await p.keyboard.press('ArrowRight');await waitRev(p,13);
 // Actual pointer resize: move one logical column and row using the rendered grid geometry.
 const rect=await size.boundingBox();assert.ok(rect);
 const unit=await p.locator('.grid').evaluate(el=>{const s=getComputedStyle(el);return {w:parseFloat(s.gridTemplateColumns)+parseFloat(s.columnGap),h:parseFloat(s.gridAutoRows)+parseFloat(s.rowGap)};});
 assert.ok(unit.w>0&&unit.h>0);const before=await p.getByRole('link',{name:/示例站点/}).first().locator('xpath=ancestor::article').boundingBox();
 await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await p.mouse.down();await p.mouse.move(rect.x+rect.width/2+unit.w,rect.y+rect.height/2+unit.h,{steps:16});await p.mouse.up();await waitRev(p,14);
 const after=await p.getByRole('link',{name:/示例站点/}).first().locator('xpath=ancestor::article').boundingBox();assert.ok(before&&after&&after.width>before.width&&after.height>before.height);
 await q.getByRole('button',{name:'同步',exact:true}).click();await waitRev(q,14);await q.getByRole('button',{name:'工作',exact:true}).click();
 const dimensions=await q.getByRole('link',{name:/示例站点/}).first().locator('xpath=ancestor::article').evaluate(el=>el.style.getPropertyValue('--tile-w'));assert.equal(dimensions,'3');assert.equal(await q.getByRole('link',{name:/示例站点/}).first().locator('xpath=ancestor::article').evaluate(el=>el.style.getPropertyValue('--tile-h')),'2');console.log('Real pointer resize increased geometry and persisted width/height in second browser context');
 await p.getByRole('button',{name:'完成编辑'}).click();await p.screenshot({path:evidence+'resized-desktop.png'});
 await p.getByRole('button',{name:'退出',exact:true}).click();await p.getByRole('button',{name:'登录',exact:true}).waitFor();await q.getByRole('button',{name:'同步',exact:true}).click();await waitRev(q,14);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log('W2 actual Chromium: login, board/folder/bookmark creation, drag, move, cross-session sync, search, reload, logout, mobile, appearance, import preview, export and zero external requests passed');
}finally{await browser.close();await new Promise(r=>server.close(r));await Promise.allSettled([authPool.end(),business.end()]);}
