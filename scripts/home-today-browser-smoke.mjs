import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEOS_CHROMIUM_PATH});
try{
 for(const [width,height] of [[1440,900],[390,844],[320,640]]){
  const page=await browser.newPage({viewport:{width,height}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(6500);
  await page.clock.setFixedTime(new Date('2026-12-11T16:01:00Z'));
  await page.route('**/api/plugins?health=static',r=>r.fulfill({json:{}}));
  await page.route('**/api/plugins',r=>r.fulfill({json:{statuses:[
   {effective:true,manifest:{kind:'native',id:'ai.intelligence',name:'AI 产品情报',entrypoints:{ui:'index.html'}}},
   {effective:false,manifest:{kind:'native',id:'network.diagnostics',name:'网络诊断中心',entrypoints:{ui:'index.html'}}}
  ]}}));
  await page.goto(process.env.LIFEOS_WORKBENCH_URL||'http://127.0.0.1:3000/');
  const dashboard=page.getByRole('region',{name:'生活仪表盘'});
  const plan=dashboard.getByRole('region',{name:'今日计划'});
  const add=plan.getByRole('textbox',{name:'新增待办'});
  await plan.getByText('暂无待办事项').waitFor();
  assert.equal(await dashboard.getByRole('heading').first().innerText(),'今日计划');
  assert.equal(await dashboard.getByText('AI 产品情报').count(),0);
  if(width>820){
   const nav=page.getByRole('navigation',{name:'已启用应用'});
   await nav.getByRole('link',{name:'AI 产品情报'}).waitFor();
   assert.equal(await nav.getByRole('link',{name:'网络诊断中心'}).count(),0);
  }
  await add.fill('已完成样例');
  await plan.getByRole('button',{name:'添加',exact:true}).click();
  await plan.getByRole('checkbox').check();
  await page.evaluate(()=>{
   const key='lifeos.home.dashboard.v1';
   const data=JSON.parse(localStorage.getItem(key));
   data.tasks.push({id:'past',text:'昨日待办',day:'2026-12-11',done:false},
    {id:'past-done',text:'昨日已做',day:'2026-12-11',done:true},
    {id:'future',text:'明天',day:'2026-12-13',done:false});
   localStorage.setItem(key,JSON.stringify(data));
  });
  await page.reload();
  await plan.getByText('延续自 2026-12-11').waitFor();
  assert.equal(await plan.getByRole('checkbox').count(),2);
  assert.match(await plan.getByRole('status').innerText(),/12\/12 · 待办 1 · 已完成 1 \/ 2/);
  assert.equal(await plan.getByRole('checkbox').first().isChecked(),false);
  for(const control of [add,plan.getByRole('checkbox').first()]){
   const box=await control.boundingBox();
   assert.ok(box&&box.y>=0&&box.y+box.height<=height,'first viewport');
  }
  await add.fill('今天需要完成的事项');
  await add.press('Enter');
  await plan.getByRole('checkbox',{name:'今天需要完成的事项'}).waitFor();
  assert.equal(await plan.getByRole('checkbox').last().isChecked(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(process.env.LIFEOS_VISUAL_DIR)await page.screenshot({path:join(process.env.LIFEOS_VISUAL_DIR,'today-'+width+'.png')});
  await plan.getByRole('checkbox',{name:/昨日待办/}).click();
  await page.reload();
  await plan.getByRole('checkbox',{name:'今天需要完成的事项'}).waitFor();
  assert.equal(await plan.getByRole('checkbox').count(),2);
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('lifeos.home.dashboard.v1')).tasks.map(t=>t.text)),['已完成样例','昨日待办','昨日已做','明天','今天需要完成的事项']);
  assert.deepEqual(errors,[]);
  console.log(width,'today-first, carryover, persistence and layout passed');
  await page.close();
 }
}finally{await browser.close()}
