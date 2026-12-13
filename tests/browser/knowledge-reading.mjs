import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Fault only the exact knowledge-reading endpoints, with no access to user data.
export async function readingRetrySmoke(page,base){
  const path=base+'/api/knowledge-reading',transcribe=path+'/transcribe';
  let reads=0,writes=0,taskReads=0,mode='transient';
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
    return route.fulfill({json:{task:null}});
  };
  await page.route(path,read);
  await page.route(transcribe,task);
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

    await dialog.getByRole('button',{name:'字幕文件',exact:true}).click();
    await dialog.getByLabel('B 站视频').fill('https://www.bilibili.com/video/BV1234567891');
    await dialog.getByLabel('资料标题').fill('测试标题');
    await dialog.locator('input[type=file]').setInputFiles('tests/fixtures/knowledge-reading/sample.srt');
    await dialog.getByText(/已解析：sample[.]srt · 2 段/).waitFor();
    await dialog.getByRole('button',{name:'确认导入'}).click();
    await dialog.getByText('测试写入未确认',{exact:true}).waitFor();
    assert.equal(writes,1,'failed explicit submission must never replay POST');
    assert.equal(await dialog.getByLabel('资料标题').inputValue(),'测试标题');
    await dialog.getByRole('button',{name:'取消'}).click();
    console.log('Knowledge reading initial 503, five attempts, explicit retry and single POST passed.');
  }finally{
    await page.unroute(path,read);
    await page.unroute(transcribe,task);
  }
}

export async function readingSmoke(page,install,openRowMenu){
  const base='http://127.0.0.1:3000';
  const pkg=join(process.env.LIFEOS_DATA_DIR,'reading.lifeos-plugin');
  execFileSync(process.execPath,['--experimental-strip-types','scripts/plugin-package.ts','pack','plugins/knowledge-reading/host-package',pkg]);
  await page.goto(base+'/plugins');
  await install(pkg);
  const row=page.getByRole('row').filter({hasText:'knowledge.reading'});
  await row.getByRole('button',{name:'启用',exact:true}).click();
  await row.getByText('已启用',{exact:true}).waitFor();
  await readingRetrySmoke(page,base);
  await page.goto(base+'/apps/knowledge.reading');
  const url='https://www.bilibili.com/video/BV1234567890';
  const add=page.getByRole('button',{name:'添加链接',exact:true});
  const openAdd=async()=>{await page.waitForFunction(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.textContent?.includes('添加链接'));return Boolean(b&&!b.disabled);});await add.click();};
  await openAdd();
  const dialog=page.getByRole('dialog',{name:'导入视频笔记'});
  await dialog.getByLabel('B 站视频').fill(url);
  await dialog.getByLabel('笔记关联的视频地址').fill(url+'/?p=1');
  const note={title:'阅读示例',noteUrl:'https://www.biji.com/mine/notes/fixture',original:'[00:00 - 00:10] 虚构原文',summary:'智能总结 · 示例'};
  // Exact extension bridge in Chromium; no live provider account.
  const sandbox={document:{querySelector:()=>({})}};
  runInNewContext(readFileSync('plugins/knowledge-reading/extension/capture.js','utf8'),sandbox);
  const deliver=(destination,value)=>page.evaluate(sandbox.deliverCapture,{destination,raw:JSON.stringify(value)});
  assert.equal(await deliver(base+'/wrong',note),false);
  assert.equal(await deliver(base+'/apps/knowledge.reading',{...note,noteUrl:'https://example.org/note'}),false);
  assert.equal(await deliver(base+'/apps/knowledge.reading',note),true);
  await dialog.getByLabel('资料标题').waitFor();
  assert.equal(await dialog.getByLabel('资料标题').inputValue(),note.title);
  assert.equal(await deliver(base+'/apps/knowledge.reading',{...note,title:'禁止覆盖'}),false);
  assert.equal(await dialog.getByLabel('资料标题').inputValue(),note.title);
  const before=await page.evaluate(async()=>await (await fetch('/api/knowledge-reading',{headers:{'X-LifeOS-Reading':'1'}})).json());
  assert.equal(before.rows.length,0,'bridge must not write before confirmation');
  await dialog.getByLabel('笔记关联的视频地址').fill('https://www.bilibili.com/video/BV0987654321');
  await dialog.getByRole('button',{name:'确认导入'}).click();
  await dialog.getByText(/请核对来源/).waitFor();
  assert.equal(await dialog.getByLabel('资料标题').inputValue(),note.title);
  await dialog.getByLabel('笔记关联的视频地址').fill(url+'/?p=1');
  await dialog.getByRole('button',{name:'确认导入'}).click();
  await page.getByText(note.original,{exact:true}).waitFor();
  assert.equal(await deliver(base+'/apps/knowledge.reading',note),false,'closed dialog must reject');
  await page.reload();
  await page.getByRole('button',{name:'AI 笔记',exact:true}).click();
  await page.getByText(note.summary,{exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR)await page.screenshot({path:join(process.env.LIFEOS_PLUGIN_UI_VISUAL_DIR,'knowledge-reading.png')});
  await openAdd();
  await dialog.getByLabel('B 站视频').fill(url+'/?p=1');
  await dialog.getByRole('button',{name:'复制规范链接'}).click();
  await dialog.getByText(/已收录/).waitFor();
  await dialog.getByRole('button',{name:'取消'}).click();
  await openAdd();
  await dialog.getByRole('button',{name:'字幕文件',exact:true}).click();
  await dialog.getByLabel('B 站视频').fill('https://www.bilibili.com/video/BV1234567891');
  await dialog.getByLabel('资料标题').fill('本地字幕示例');
  await dialog.locator('input[type=file]').setInputFiles('tests/fixtures/knowledge-reading/sample.srt');
  await dialog.getByText(/已解析：sample.srt · 2 段/).waitFor();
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
  await dialog.getByLabel('资料标题').fill('本机转写测试');
  await dialog.locator('input[type=file]').setInputFiles('tests/fixtures/knowledge-reading/sample.wav');
  await dialog.getByRole('button',{name:'开始本机转写'}).click();
  await dialog.getByText(/本机转写尚未配置/).waitFor({timeout:20000});
  await page.reload();
  await page.waitForFunction(async()=>{
    const response=await fetch('/api/knowledge-reading/transcribe',{headers:{'X-LifeOS-Reading':'1'}});
    if(!response.ok)return false;
    const data=await response.json();return data.task?.state==='failed';
  },null,{timeout:15000});
  await openAdd();
  await dialog.getByRole('button',{name:'本机转写',exact:true}).click();
  await dialog.getByText(/本机转写尚未配置/).waitFor();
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
  console.log('Knowledge reading desktop import, tabs, reload, duplicate guard, disable and purge passed (fictional)');
}
