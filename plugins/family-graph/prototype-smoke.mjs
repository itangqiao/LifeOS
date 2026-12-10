import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const server=spawn(process.execPath,['--experimental-strip-types','plugins/family-graph/prototype.mjs'],{stdio:['ignore','pipe','inherit']});
let browser;
try{
 const url=await new Promise((resolve,reject)=>{let data='';const timeout=setTimeout(()=>reject(Error('prototype timeout')),10000);server.stdout.on('data',chunk=>{data+=chunk;const m=data.match(/FAMILY_PROTOTYPE_URL=(http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timeout);resolve(m[1]);}});server.once('exit',()=>{clearTimeout(timeout);reject(Error('prototype exited'));});});
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport});
  await page.goto(url);
  await page.locator('.node').first().waitFor();
  assert.equal(await page.locator('.node').count(),5);
  assert.equal((await page.request.post(url+'/api',{data:{op:'view'}})).status(),403);
  await page.getByRole('button',{name:'放大',exact:true}).click();
  const n=page.locator('.node[data-id="father"]');
  await n.scrollIntoViewIfNeeded();await n.focus();await page.keyboard.press('Enter');
  await page.locator('.edge.highlight').first().waitFor();
  await page.locator('#node-actions').waitFor();
  assert.equal(await page.locator('#node-edit').isVisible(),true);
  if(viewport.width===1280){
   const rect=await n.boundingBox(),old=await n.getAttribute('transform');
   await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+20,rect.y+rect.height/2+15,{steps:5});await page.mouse.up();
   assert.notEqual(await n.getAttribute('transform'),old);
  }
  await page.locator('#reset').click();await page.locator('.edge.highlight').first().waitFor({state:'detached'});
  await page.locator('#search').fill('外公');await page.locator('#find').click();await page.getByText('匹配 1 位成员',{exact:true}).waitFor();
  await page.getByRole('button',{name:'双向查询',exact:true}).first().click();
  await page.locator('#from').selectOption('ego');await page.locator('#to').selectOption('father');
  await page.locator('#query').click();await page.locator('#pair-result .result').first().waitFor();
  assert.match(await page.locator('#pair-result').innerText(),/爸爸|父亲/);
  await page.getByRole('button',{name:'资料检查',exact:true}).click();
  await page.locator('#quality-summary').waitFor();
  assert.match(await page.locator('#quality-summary').innerText(),/需核对/);
  assert.ok(await page.locator('#ranks details').count()>0);
  await page.getByRole('button',{name:'成员编辑',exact:true}).click();
  await page.locator('#member').selectOption('father');
  const newName='虚构修改'+viewport.width;
  await page.locator('#name').fill(newName);await page.locator('#preview').click();
  await page.locator('#apply:enabled').waitFor();await page.locator('#apply').click();
  await page.getByText('已修改内存示例',{exact:true}).waitFor();
  assert.equal(await page.locator('#name').inputValue(),newName);
  const commit=async()=>{await page.locator('#preview').click();await page.locator('#apply:enabled').waitFor();await page.locator('#apply').click();await page.locator('#apply:disabled').waitFor();await page.getByText('已修改内存示例',{exact:true}).waitFor();};
  const id='new_'+viewport.width;
  await page.locator('#operation').selectOption('add-person');await page.locator('#new-id').fill(id);await page.locator('#name').fill('虚构新增');await commit();
  await page.locator('#operation').selectOption('add-link');await page.locator('#member').selectOption('father');await page.locator('#target').selectOption(id);await page.locator('#kind').selectOption('biological');await commit();
  await page.locator('#operation').selectOption('set-title');await page.locator('#member').selectOption('father');await page.locator('#target').selectOption(id);await page.locator('#title').fill('示例称谓');await commit();
  await page.locator('#operation').selectOption('remove-person');await page.locator('#member').selectOption(id);await page.locator('#preview').click();
  await page.getByText('操作校验失败：请核对成员、关系和必填字段',{exact:true}).waitFor();assert.equal(await page.locator('#apply').isDisabled(),true);
  await page.locator('#operation').selectOption('remove-title');await page.locator('#member').selectOption('father');await page.locator('#target').selectOption(id);await commit();
  await page.locator('#operation').selectOption('remove-link');await page.locator('#member').selectOption('father');await page.locator('#target').selectOption(id);await commit();
  await page.locator('#operation').selectOption('remove-person');await page.locator('#member').selectOption(id);await commit();
  assert.equal(await page.locator('#member option[value="'+id+'"]').count(),0);
  await page.locator('#undo').click();await page.getByText('已撤销',{exact:true}).waitFor();
  assert.equal(await page.locator('#member option[value="'+id+'"]').count(),1);
  await page.locator('#redo').click();await page.getByText('已重做',{exact:true}).waitFor();
  assert.equal(await page.locator('#member option[value="'+id+'"]').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.close();
 }
 console.log('Fictional workbench Chromium: graph, zoom, path, pair and in-memory edit passed.');
}finally{await browser?.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
