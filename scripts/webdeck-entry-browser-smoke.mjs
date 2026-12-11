import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:3000',browser=await chromium.launch({headless:true});
try{
 const manager=await browser.newPage(),home=await browser.newPage({viewport:{width:1440,height:900}});
 await manager.goto(base+'/plugins');await manager.getByText('页面服务就绪',{exact:true}).waitFor();await home.goto(base);
 assert.equal((await fetch(base+'/api/webdeck/entry')).status,403);
 const installUrl=base+'/api/plugins?action=builtin-install';
 const post=(body,origin=base)=>fetch(installUrl,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
 assert.equal((await post({id:'../webdeck'})).status,400);
 assert.equal((await post({id:'webdeck.bookmarks',path:'plugins/example'})).status,400);
 assert.equal((await post({id:'webdeck.bookmarks'},'https://evil.example')).status,403);
 await manager.getByRole('button',{name:'一键安装网页收藏',exact:true}).click();
 const row=manager.getByRole('row').filter({hasText:'webdeck.bookmarks'});await row.getByText('已停用',{exact:true}).waitFor();
 assert.equal(await home.getByRole('link',{name:'网页收藏',exact:true}).count(),0);
 await row.getByRole('button',{name:'启用',exact:true}).click();
 const link=home.getByRole('link',{name:'网页收藏',exact:true});await link.waitFor();assert.equal(await link.getAttribute('href'),'/apps/webdeck.bookmarks');assert.equal(await link.count(),1);assert.equal(await home.getByRole('navigation',{name:'已启用应用'}).getByRole('link',{name:'网页收藏',exact:true}).count(),1);assert.ok(await link.evaluate(el=>{const primary=document.querySelector('.primary-navigation'),management=document.querySelector('.management-navigation');return el.closest('.app-navigation')!==null&&el.getBoundingClientRect().y>=primary.getBoundingClientRect().bottom&&el.getBoundingClientRect().bottom<=management.getBoundingClientRect().top&&el===el.closest('.app-navigation').querySelector('.nav-item:last-child');}));
 await link.click();await home.getByRole('region',{name:'网页收藏工作区'}).waitFor();const open=home.getByRole('link',{name:'打开收藏桌面'});await open.waitFor();
 assert.equal(await open.getAttribute('href'),'https://127.0.0.1:3443/');assert.equal(await open.getAttribute('rel'),'noopener noreferrer');assert.equal(await home.locator('iframe').count(),0);
 if(process.env.LIFEOS_VISUAL_DIR)await home.screenshot({path:join(process.env.LIFEOS_VISUAL_DIR,'webdeck-formal-entry.png')});
 assert.equal((await fetch(base+'/api/webdeck/entry',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
 await row.getByRole('button',{name:'停用',exact:true}).click();await home.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();await link.waitFor({state:'detached'});assert.equal((await fetch(base+'/api/webdeck/entry')).status,403);
 await row.getByRole('button',{name:'卸载',exact:true}).click();await manager.getByRole('button',{name:'下一步',exact:true}).click();await manager.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();await row.waitFor({state:'detached'});
 // Keep the external package import regression and ensure duplicates never replace an installation.
 await manager.locator('input[type=file]').setInputFiles(process.argv[2]);await manager.getByRole('button',{name:'检查安装包',exact:true}).click();await manager.getByRole('button',{name:'确认安装文件',exact:true}).click();
 await row.getByText('已停用',{exact:true}).waitFor();
 assert.equal((await post({id:'webdeck.bookmarks'})).status,409);
 await row.getByRole('button',{name:'卸载',exact:true}).click();await manager.getByRole('button',{name:'下一步',exact:true}).click();await manager.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();await row.waitFor({state:'detached'});
 console.log('WebDeck builtin install, origin/path rejection, enable/entry/disable, manual import, duplicate rejection and keep-data uninstall passed');
}finally{await browser.close();}
