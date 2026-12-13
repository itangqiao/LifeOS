import assert from 'node:assert/strict';
import {join} from 'node:path';
import {writeFileSync,mkdirSync,rmdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Fault only the exact knowledge-reading endpoints, with no access to user data.
export async function readingRetrySmoke(page,base){
  const path=base+'/api/knowledge-reading',transcribe=path+'/transcribe';
  let reads=0,writes=0,taskReads=0,saveRetries=0,mode='transient';
  const pending={id:'00000000-0000-4000-8000-000000000001',key:'BV1234567892:1',sourceUrl:'https://www.bilibili.com/video/BV1234567892',title:'待保存示例',fileName:'sample.wav',state:'pending-save',phase:'saving',progress:100,error:'逐字稿已保留',createdAt:'2026-12-13T00:00:00.000Z',updatedAt:'2026-12-13T00:00:01.000Z'};
  const read=async route=>{
    if(route.request().method()!=='GET'){
      writes++;
      return route.fulfill({status:503,json:{error:'测试写入未确认'}});
    }
    reads++;
    if(mode==='persistent'||(mode==='transient'&&reads===1)){
      return route.fulfill({status:503,contentType:'text/plain',body:'temporary service unavailable'});
    }
    return route.fulfill({json:{revision:'fixture',rows:[]}});
  };
  const task=async route=>{
    assert.equal(route.request().method(),'GET');
    taskReads++;
    const requested=route.request().headers()['x-lifeos-reading-environment']==='1';
    return route.fulfill({json:{task:mode==='pending'?pending:null,...(requested?{environment:{status:mode==='pending'?'busy':'missing-config'}}:{})}});
  };
  const retryPath=transcribe+'/'+pending.id;
  const retrySave=async route=>{
    assert.equal(route.request().method(),'POST');
    assert.deepEqual(route.request().postDataJSON(),{retrySave:true});
    saveRetries++;
    return route.fulfill({json:{task:{...pending,state:'completed',phase:'complete',error:undefined}}});
  };
  await page.route(path,read);
  await page.route(transcribe,task);
  await page.route(retryPath,retrySave);
  try{
    const panel=page.getByRole('region',{name:'知识精读'});
    const add=panel.getByRole('button',{name:'添加链接',exact:true});
    const retry=panel.getByRole('button',{name:'重试读取资料库',exact:true});
    await page.goto(base+'/apps/knowledge.reading');
    await add.click();
    const dialog=page.getByRole('dialog',{name:'导入视频笔记'});
    await dialog.waitFor();
    assert.equal(reads,2,'a transient 503 should recover after a bounded GET retry');
    assert.equal(taskReads,1,'read task state only after shelf success');
    assert.equal(await retry.count(),0);
    assert.equal(writes,0);
    await dialog.getByRole('button',{name:'取消'}).click();

    mode='persistent';
    await page.reload();
    await retry.waitFor();
    assert.match(await panel.getByRole('alert').textContent(),/资料库读取失败/);
    assert.equal(await add.isDisabled(),true);
    assert.equal(reads,7,'persistent 503 must stop after five GET attempts');
    assert.equal(taskReads,1,'a failed shelf must not continue initial reads');
    assert.equal(writes,0);

    mode='ready';
    await retry.click();
    await add.click();
    await dialog.waitFor();
    assert.equal(await retry.count(),0);
    assert.equal(reads,8);
    assert.equal(taskReads,2);
    assert.equal(writes,0,'manual retry must remain read-only');
    await dialog.getByRole('button',{name:'连接与授权',exact:true}).click();
    const connection=dialog.getByRole('region',{name:'连接与授权'});
    await connection.getByText('缺少本机转写配置',{exact:true}).waitFor();
    assert.match(await connection.innerText(),/平台字幕读取接口尚未接入/);
    assert.match(await connection.innerText(),/本版本不发送任何媒体到云端/);
    await dialog.getByRole('button',{name:'连接与授权',exact:true}).click();
    assert.equal(await connection.count(),0);
    assert.equal(await dialog.getByLabel('字幕预览').count(),0,'empty subtitle preview must not occupy the import form');

    await dialog.getByRole('button',{name:'字幕文件',exact:true}).click();
    await dialog.getByLabel('B 站视频').fill('https://www.bilibili.com/video/BV1234567891');
    await dialog.getByRole('button',{name:'检查链接'}).click();
    await dialog.getByLabel('资料标题').fill('测试标题');
    await dialog.locator('input[type=file]').setInputFiles('plugins/knowledge-reading/tests/fixtures/sample.srt');
    await dialog.getByText(/已解析：sample[.]srt · 2 段/).waitFor();
    await dialog.getByRole('button',{name:'确认导入'}).click();
    await dialog.getByText('测试写入未确认',{exact:true}).waitFor();
    assert.equal(writes,1,'failed explicit submission must never replay POST');
    assert.equal(await dialog.getByLabel('资料标题').inputValue(),'测试标题');
    await dialog.getByRole('button',{name:'取消'}).click();
    mode='pending';
    await page.reload();
    await add.click();
    await dialog.getByRole('button',{name:'仅重试保存'}).waitFor();
    assert.equal(await dialog.getByRole('button',{name:'开始本机转写'}).isDisabled(),true);
    await dialog.getByRole('button',{name:'仅重试保存'}).click();
    await dialog.getByRole('status').filter({hasText:'逐字稿已保存'}).waitFor();
    assert.equal(saveRetries,1);
    assert.equal(writes,1,'save-only retry must not replay subtitle or upload POST');
    await dialog.getByRole('button',{name:'取消'}).click();
    console.log('Knowledge reading initial 503, five attempts, explicit retry, single POST and save-only retry passed.');
  }finally{
    await page.unroute(path,read);
    await page.unroute(transcribe,task);
    await page.unroute(retryPath,retrySave);
  }
}

export async function readingSmoke(page,_install,openRowMenu){
  const base='http://127.0.0.1:3000';
  await page.goto(base+'/plugins');
  const plan=await (await fetch(base+'/api/plugins?builtin=knowledge-reading')).json();
  assert.equal(plan.id,'knowledge.reading');
  await page.getByRole('button',{name:'插件目录',exact:true}).click();
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url()===base+'/api/plugins?action=builtin-install'&&r.request().method()==='POST'),
    page.getByRole('button',{name:'一键安装知识精读',exact:true}).click(),
  ]);
  assert.deepEqual(response.request().postDataJSON(),{id:plan.id,token:plan.token,sha256:plan.sha256});
  assert.equal(response.status(),201);
  await page.locator('#installed-plugins').waitFor();
  const row=page.getByRole('row').filter({hasText:'knowledge.reading'});
  await row.getByRole('button',{name:'启用',exact:true}).click();
  await row.getByText('已启用',{exact:true}).waitFor();
  await readingRetrySmoke(page,base);
  await page.goto(base+'/apps/knowledge.reading');
  // Real outer-lock contention on the isolated test store. Remove only the
  // directory created by this test, never an application-owned lock.
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent?.includes('添加链接')&&!b.disabled));
  const outerLock=join(process.env.LIFEOS_PLUGIN_HOME,'.catalog-write.lock');
  mkdirSync(outerLock,{mode:0o700});
  try{
   const statuses=await page.evaluate(async()=>{
    const headers={'X-LifeOS-Reading':'1'};
    const a=await fetch('/api/knowledge-reading',{headers});
    const b=await fetch('/api/knowledge-reading/transcribe',{headers});
    const c=await fetch('/api/knowledge-reading/transcribe/00000000-0000-4000-8000-000000000000',{headers});
    return [a.status,b.status,c.status];
   });
   assert.deepEqual(statuses,[409,409,409]);
   assert.ok(existsSync(outerLock),'readers must not clear an active or stale outer lock');
  }finally{rmdirSync(outerLock);}
  await page.reload();
  const url='https://www.bilibili.com/video/BV1234567890';
  const add=page.getByRole('button',{name:'添加链接',exact:true});
  const openAdd=async()=>{try{await page.waitForFunction(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent?.includes('添加链接'));return Boolean(b&&!b.disabled);});}catch(error){console.error('Knowledge reading readiness:',await page.getByRole('main').innerText().catch(()=>'<unavailable>'));throw error;}await add.click();};
  await openAdd();
  const dialog=page.getByRole('dialog',{name:'导入视频笔记'});
  // Seed an isolated pre-upgrade archive, never write through the retired API.
  const note={key:'BV1234567890:1',sourceUrl:url,title:'阅读示例',providerNoteId:'fixture',original:'[00:00 - 00:10] 虚构原文',summary:'智能总结 · 示例',savedAt:'2026-12-13T00:00:00.000Z'};
  const archivePath=join(process.env.LIFEOS_PLUGIN_HOME,'business',createHash('sha256').update('knowledge.reading').digest('hex'),'notes','notes-v1.json');
  writeFileSync(archivePath,JSON.stringify([note]),{mode:0o600,flag:'wx'});
  assert.equal(await dialog.getByRole('button',{name:'得到大脑',exact:true}).count(),0);
  assert.equal(await dialog.locator('[data-lifeos-reading-import]').count(),0);
  const result=await page.evaluate(async ({url,note})=>{
    const s=await (await fetch('/api/knowledge-reading',{headers:{'X-LifeOS-Reading':'1'}})).json();
    const response=await fetch('/api/knowledge-reading',{method:'POST',headers:{'X-LifeOS-Reading':'1','Content-Type':'application/json'},body:JSON.stringify({sourceKind:'biji',sourceUrl:url+'?p=2',observedUrl:url+'?p=2',noteUrl:'https://www.biji.com/mine/notes/new-fixture',title:note.title,original:note.original,summary:note.summary,revision:s.revision,confirmed:true})});
    return response.status;
  },{url,note});
  assert.equal(result,400,'retired provider writes must be refused');
  await dialog.getByRole('button',{name:'取消'}).click();
  await page.reload();
  await page.getByRole('button',{name:'AI 笔记',exact:true}).click();
  await page.getByText(note.summary,{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const layoutKey='lifeos.knowledge-reading.layout.v1';
  const workbench=page.getByTestId('reading-workbench');
  const library=page.locator('#reading-library');
  const inspector=page.locator('#reading-inspector');
  const left=page.getByRole('separator',{name:'调整资料栏宽度'});
  const right=page.getByRole('separator',{name:'调整详情栏宽度'});
  await page.setViewportSize({width:2560,height:1440});
  await left.waitFor();await right.waitFor();
  const before=await library.boundingBox();
  await left.focus();await left.press('End');
  assert.equal(await left.getAttribute('aria-valuenow'),'352');
  assert.ok((await library.boundingBox()).width>before.width);
  const grip=await right.boundingBox();
  await page.mouse.move(grip.x+grip.width/2,grip.y+40);await page.mouse.down();
  await page.mouse.move(grip.x+grip.width/2+64,grip.y+40,{steps:4});await page.mouse.up();
  assert.equal(await right.getAttribute('aria-valuenow'),'256');
  await page.getByRole('button',{name:'详情栏',exact:true}).click();
  assert.equal(await inspector.isVisible(),false);
  await page.reload();await workbench.waitFor();
  await page.getByText(note.original,{exact:true}).waitFor();
  assert.equal(await left.getAttribute('aria-valuenow'),'352');
  assert.equal(await inspector.isVisible(),false);
  await page.getByRole('button',{name:'详情栏',exact:true}).click();
  assert.equal(await right.getAttribute('aria-valuenow'),'256');
  await page.getByRole('button',{name:'资料栏',exact:true}).click();
  assert.equal(await library.isVisible(),false);
  await page.getByRole('button',{name:'资料栏',exact:true}).click();
  assert.equal(await left.getAttribute('aria-valuenow'),'352');
  const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),layoutKey);
  assert.deepEqual(stored,{leftWidth:352,rightWidth:256,leftCollapsed:false,rightCollapsed:false});
  for(const [width,height] of [[2560,1440],[1440,900]]){
   await page.setViewportSize({width,height});
   const geometry=await workbench.evaluate(grid=>{
    const nav=grid.querySelector('nav'),article=grid.querySelector('article'),aside=grid.querySelector('aside');
    const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,overflow:getComputedStyle(e).overflowY};};
    return {grid:box(grid),library:box(nav),read:box(article),inspector:box(aside),pageWidth:document.documentElement.scrollWidth,viewport:innerWidth};
   });
   assert.ok(geometry.pageWidth<=geometry.viewport,'no page horizontal overflow');
   assert.ok(geometry.read.width>=360,'minimum useful reader width');
   for(const pane of [geometry.library,geometry.read,geometry.inspector])assert.equal(pane.overflow,'auto');
   if(width===2560)assert.ok(geometry.inspector.x>geometry.read.x&&geometry.read.x>geometry.library.x,'wide workspace has three side-by-side panes');
   console.log('Reading desktop geometry',width,height,JSON.stringify(geometry));
   if(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR)await page.screenshot({path:join(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR,width===1440?'knowledge-reading.png':'knowledge-reading-2560.png')});
  }
  await page.evaluate(key=>localStorage.removeItem(key),layoutKey);
  await page.reload();await workbench.waitFor();
  await page.getByText(note.original,{exact:true}).waitFor();
  await openAdd();
  await dialog.getByLabel('B 站视频').fill(url+'/?p=1');
  await dialog.getByRole('button',{name:'检查链接'}).click();
  await dialog.getByRole('status').filter({hasText:'已收录'}).waitFor();
  await dialog.getByRole('button',{name:'取消'}).click();
  await openAdd();
  await dialog.getByRole('button',{name:'字幕文件',exact:true}).click();
  await dialog.getByLabel('B 站视频').fill('https://www.bilibili.com/video/BV1234567891');
  await dialog.getByRole('button',{name:'检查链接'}).click();
  assert.equal(await dialog.getByTestId('collection-stage').filter({hasText:'B 站已有字幕'}).count(),0,'no fabricated remote provider probe');
  await dialog.getByRole('button',{name:'连接与授权',exact:true}).click();
  const connection=dialog.getByRole('region',{name:'连接与授权'});
  await connection.getByText(/平台字幕读取接口尚未接入/).waitFor();
  await connection.getByText('缺少本机转写配置',{exact:true}).waitFor();
  const preflight=await page.evaluate(async()=>{
   const headers={'X-LifeOS-Reading':'1'};
   const plain=await fetch('/api/knowledge-reading/transcribe',{headers});
   const explicit=await fetch('/api/knowledge-reading/transcribe',{headers:{...headers,'X-LifeOS-Reading-Environment':'1'}});
   return {plain:await plain.json(),explicit:await explicit.json(),status:explicit.status};
  });
  assert.equal(preflight.status,200);
  assert.deepEqual(preflight.explicit.environment,{status:'missing-config'});
  assert.equal(Object.hasOwn(preflight.plain,'environment'),false);
  await dialog.getByRole('button',{name:'连接与授权',exact:true}).click();
  if(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR)await page.screenshot({path:join(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR,'knowledge-reading-pipeline.png')});
  await dialog.getByLabel('资料标题').fill('本地字幕示例');
  await dialog.locator('input[type=file]').setInputFiles('plugins/knowledge-reading/tests/fixtures/sample.srt');
  await dialog.getByText(/已解析：sample.srt · 2 段/).waitFor();
  await dialog.getByText('字幕预览 · 2 段',{exact:true}).click();
  assert.match(await dialog.getByLabel('字幕预览').inputValue(),/你好，世界。/);
  await dialog.getByRole('button',{name:'确认导入'}).click();
  await dialog.waitFor({state:'hidden'});
  await page.getByRole('heading',{name:'本地字幕示例',exact:true}).waitFor();
  const transcript=page.getByTestId('reading-transcript');
  await transcript.waitFor();
  assert.ok(((await transcript.textContent())??'').includes('你好，世界。'));
  await page.reload();
  await page.getByRole('heading',{name:'本地字幕示例',exact:true}).waitFor();
  await page.getByTestId('reading-transcript').waitFor();
  assert.ok(((await page.getByTestId('reading-transcript').textContent())??'').includes('这是本地字幕导入测试。'));
  await openAdd();
  await dialog.getByRole('button',{name:'本机转写',exact:true}).click();
  await dialog.getByLabel('B 站视频').fill('https://www.bilibili.com/video/BV1234567892');
  await dialog.getByRole('button',{name:'检查链接'}).click();
  await dialog.getByLabel('资料标题').fill('本机转写测试');
  await dialog.locator('input[type=file]').setInputFiles('plugins/knowledge-reading/tests/fixtures/sample.wav');
  const start=dialog.getByRole('button',{name:'开始本机转写'});
  await start.hover();
  assert.equal(await start.evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)','filled primary action text remains visible on hover');
  const taskPath=/\/api\/knowledge-reading\/transcribe\/[^/?]+$/;
  const lockNotice=dialog.getByRole('status').filter({hasText:'任务状态正在更新，请稍后重试。'});
  let simulatedLock=false;
  const taskRead=async route=>{
   if(!simulatedLock&&route.request().method()==='GET'){
    simulatedLock=true;
    return route.fulfill({status:409,json:{error:'任务状态正在更新，请稍后重试。'}});
   }
   return route.continue();
  };
  await page.route(taskPath,taskRead);
  try{
   await start.click();
   await lockNotice.waitFor();
   await dialog.getByRole('alert').filter({hasText:'本机转写尚未配置'}).waitFor({timeout:20000});
   await lockNotice.waitFor({state:'detached'});
  }finally{await page.unroute(taskPath,taskRead);}
  await dialog.getByText('采集详情',{exact:true}).click();
  assert.equal(await dialog.getByTestId('collection-stage').filter({hasText:'本机 Whisper'}).getAttribute('data-state'),'error');
  const taskPanel=dialog.getByRole('region',{name:'本机转写任务'});
  assert.match(await taskPanel.innerText(),/失败 · sample\.wav/);
  assert.doesNotMatch(await taskPanel.innerText(),/已完成 · sample\.wav/);
  if(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR){
    await taskPanel.getByRole('alert').scrollIntoViewIfNeeded();
    await page.screenshot({path:join(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR,'knowledge-reading-pipeline-failure.png')});
  }
  await page.reload();
  // Let the real page finish its initial sequential reads before probing the same fail-fast lock.
  await openAdd();
  await dialog.getByRole('button',{name:'本机转写',exact:true}).click();
  await dialog.getByRole('alert').filter({hasText:'本机转写尚未配置'}).waitFor();
  await page.waitForFunction(async()=>{
    const response=await fetch('/api/knowledge-reading/transcribe',{headers:{'X-LifeOS-Reading':'1'}});
    if(!response.ok)return false;
    const data=await response.json();return data.task?.state==='failed';
  },null,{timeout:15000});
  await page.goto(base+'/plugins');
  await openRowMenu(row);
  await row.getByRole('button',{name:'停用',exact:true}).click();
  await row.getByText('已停用',{exact:true}).waitFor();
  assert.equal(await page.evaluate(async()=> (await fetch('/api/knowledge-reading',{headers:{'X-LifeOS-Reading':'1'}})).status),403);
  await openRowMenu(row);
  await row.getByRole('button',{name:'卸载',exact:true}).click();
  await page.getByRole('button',{name:'下一步',exact:true}).click();
  await page.getByRole('radio',{name:'彻底删除受影响插件的专属业务文件'}).check();
  await page.getByLabel('输入插件 ID knowledge.reading 以二次确认删除').fill('knowledge.reading');
  await page.getByRole('button',{name:'确认卸载并删除数据',exact:true}).click();
  await page.getByText('暂无已安装插件，请查看内置插件安装引导或选择安装包。').waitFor();
  console.log('Knowledge reading desktop legacy read-only, status lamps, import, reload, duplicate guard, disable and purge passed (fictional)');
}
