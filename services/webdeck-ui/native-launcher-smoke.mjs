// Real production launcher, same PG fixture as the earlier legacy and migration smoke.
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn,spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
const root=await mkdtemp(join(tmpdir(),'lifeos-native-')),origin='https://127.0.0.1:3444';
const env={...process.env,LIFEOS_PLUGIN_HOME:join(root,'store'),LIFEOS_DATA_DIR:root,LIFEOS_RUNTIME_HOME:join(root,'runs'),LIFEOS_APPROVAL_HOME:join(root,'approvals'),LIFEOS_MANAGED_HOME:join(root,'managed'),LIFEOS_SHELL_PORT:'3000',LIFEOS_WEBDECK_NATIVE:'1',LIFEOS_HTTPS_ORIGIN:origin,LIFEOS_HTTPS_KEY:process.env.WEBDECK_TLS_KEY,LIFEOS_HTTPS_CERT:process.env.WEBDECK_TLS_CERT,WEBDECK_AUTH_SECRET:'webdeck-isolated-fixture-only-0123456789abcdef'};
for(const k of ['WEBDECK_ADMIN_DATABASE_URL','WEBDECK_ORIGIN','LIFEOS_WEBDECK_ORIGIN','LIFEOS_WEBDECK_PARENT_ORIGIN','WEBDECK_EMBED_PARENT_ORIGIN','WEBDECK_BIND','WEBDECK_PORT','LIFEOS_WEBDECK_MANAGED'])delete env[k];
const fixture=join(root,'webdeck.lifeos-plugin');
let shell,browser;
try{
 const pack=spawnSync(process.execPath,['--experimental-strip-types','scripts/plugin-package.ts','pack','plugins/webdeck/host-package',fixture],{encoding:'utf8',env});assert.equal(pack.status,0,pack.stderr);
 const preflight=spawnSync(process.execPath,['--experimental-strip-types','services/webdeck/check-deployment.mjs'],{encoding:'utf8',env,timeout:15000});assert.equal(preflight.status,0,preflight.stderr);assert.match(preflight.stdout,/native deployment preflight passed/);
 shell=spawn(process.execPath,['--experimental-strip-types','scripts/lifeos.mjs','start'],{env,stdio:'inherit'});
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/plugins')).ok)break;}catch{}if(i===99)throw Error('native launcher readiness timeout');await new Promise(r=>setTimeout(r,300));}
 browser=await chromium.launch({headless:true});const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}});
 console.log('Native launcher: HTTPS ready');
 const manager=await ctx.newPage();await manager.goto(origin+'/plugins');await manager.getByText('页面服务就绪',{exact:true}).waitFor();
 await manager.locator('input[type=file]').setInputFiles(fixture);await manager.getByRole('button',{name:'检查安装包',exact:true}).click();await manager.getByRole('button',{name:'确认安装文件',exact:true}).click();
 const row=manager.getByRole('row').filter({hasText:'webdeck.bookmarks'});await row.getByText('已停用',{exact:true}).waitFor();assert.equal((await fetch(origin+'/api/webdeck/workspace')).status,403);
 await row.getByRole('button',{name:'启用',exact:true}).click();await row.getByText('已启用',{exact:true}).waitFor();assert.equal((await fetch(origin+'/api/webdeck/workspace')).status,503);
 await manager.getByRole('button',{name:'启动网页收藏服务',exact:true}).click();await manager.getByText('服务运行中',{exact:true}).waitFor({timeout:30000});
 console.log('Native launcher: service running');
 const page=await ctx.newPage();await page.goto(origin+'/apps/webdeck.bookmarks');const region=page.getByRole('region',{name:'网页收藏工作区'});
 await region.getByLabel('邮箱').fill('second@example.invalid');await region.getByLabel('密码').fill('fixture-Long-password-2026');await region.getByRole('button',{name:'登录',exact:true}).click();
 await region.getByRole('button',{name:'原生宿主验收',exact:true}).waitFor();assert.equal(await region.locator('iframe').count(),0);
 assert.equal((await fetch('http://127.0.0.1:3000/api/webdeck/workspace')).status,404);await assert.rejects(fetch('https://127.0.0.1:3443/'));
 await page.screenshot({path:'services/webdeck-ui/evidence/native-launcher.png'});
 await manager.getByRole('button',{name:'停止网页收藏服务',exact:true}).click();await manager.getByText('服务已停止',{exact:true}).waitFor({timeout:15000});assert.equal((await fetch(origin+'/api/webdeck/workspace')).status,503);
 assert.equal((await fetch(origin+'/api/plugins')).status,200);
 await manager.getByRole('button',{name:'启动网页收藏服务',exact:true}).click();await manager.getByText('服务运行中',{exact:true}).waitFor({timeout:30000});
 await page.reload();await region.getByRole('button',{name:'原生宿主验收',exact:true}).waitFor();
 await row.getByRole('button',{name:'停用',exact:true}).click();await page.getByRole('heading',{name:'应用未启用或不可用'}).waitFor();assert.equal((await fetch(origin+'/api/webdeck/workspace')).status,403);
 await manager.getByText('服务已停止',{exact:true}).waitFor({timeout:15000});
 await row.getByRole('button',{name:'卸载',exact:true}).click();await manager.getByRole('button',{name:'下一步',exact:true}).click();await manager.getByRole('button',{name:'确认卸载并保留数据',exact:true}).click();await row.waitFor({state:'detached'});
 await manager.locator('input[type=file]').setInputFiles(fixture);await manager.getByRole('button',{name:'检查安装包',exact:true}).click();await manager.getByRole('button',{name:'确认安装文件',exact:true}).click();await row.getByText('已停用',{exact:true}).waitFor();await row.getByRole('button',{name:'启用',exact:true}).click();await row.getByText('已启用',{exact:true}).waitFor();
 await manager.getByRole('button',{name:'启动网页收藏服务',exact:true}).click();await manager.getByText('服务运行中',{exact:true}).waitFor({timeout:30000});await page.reload();await region.getByRole('button',{name:'原生宿主验收',exact:true}).waitFor();
 console.log('Actual native production launcher: one HTTPS host, no independent listener, old account/data, authenticated React UI, stop/restart, disable automatic stop and keep-data reinstall passed');
}finally{await browser?.close();if(shell){shell.kill('SIGTERM');await new Promise(r=>{if(shell.exitCode!==null||shell.signalCode!==null)r();else shell.once('exit',r);});}await rm(root,{recursive:true,force:true});}
