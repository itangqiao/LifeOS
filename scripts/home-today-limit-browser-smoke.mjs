import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';

const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base=new URL(process.env.LIFEOS_WORKBENCH_URL||'http://127.0.0.1:3000').origin;
const key='lifeos.home.dashboard.v1';
const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEOS_CHROMIUM_PATH});
try{
 for(const scenario of [{count:99,history:true},{count:100,history:true},{count:100,history:false}]){
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],unexpected=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.clock.setFixedTime(new Date('2026-12-12T18:00:00Z'));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin===base&&url.pathname==='/api/plugins')return route.fulfill({json:url.search?{}:{statuses:[]}});
   if(url.origin===base&&!url.pathname.startsWith('/api/'))return route.continue();
   unexpected.push(url.origin+url.pathname);
   return route.abort();
  });
  await page.addInitScript(({base,key,scenario})=>{
   if(location.origin!==base)return;
   if(!sessionStorage.getItem('lifeos-cap-fixture')){
    localStorage.setItem(key,JSON.stringify({tasks:Array.from({length:scenario.count},(_,i)=>({
     id:'fixture-'+i,text:'合成事项 '+i,day:scenario.history?'2026-12-10':'2026-12-13',done:scenario.history,
    })),goals:[],links:[],note:'',city:''}));
    sessionStorage.setItem('lifeos-cap-fixture','1');
   }
   const set=Storage.prototype.setItem;
   window.fixtureWrites=0;
   Storage.prototype.setItem=function(k,v){if(this===localStorage&&k===key)window.fixtureWrites++;return set.call(this,k,v);};
  },{base,key,scenario});
  await page.goto(base);
  const plan=page.getByRole('region',{name:'今日计划'});
  const input=plan.getByRole('textbox',{name:'新增待办'});
  await input.fill('合成新事项');
  const add=plan.getByRole('button',{name:'添加',exact:true});
  const cleanup=plan.getByRole('button',{name:'清理已完成历史事项',exact:true});
  const cap=plan.getByText('计划记录已达 100 条上限', {exact:false});
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).tasks,key);
  if(scenario.history)await plan.getByText('暂无待办事项').waitFor();
  assert.equal(await cap.isVisible(),scenario.count===100);
  assert.equal(await add.isEnabled(),scenario.count===99);
  assert.equal(await cleanup.count(),scenario.history?1:0);
  assert.equal(await page.evaluate(()=>window.fixtureWrites),0);
  if(scenario.count===99){
   await input.press('Enter');
   await plan.getByRole('checkbox',{name:'合成新事项'}).waitFor();
   assert.equal((await stored()).length,100);
   await cap.waitFor();
  }else{
   assert.equal(await input.getAttribute('aria-describedby'),'life-task-limit');
   assert.match(await cap.innerText(),scenario.history?/清理已完成历史事项后/:/删除不再需要的现有事项后/);
   const before=await stored();
   await input.press('Enter');
   assert.deepEqual(await stored(),before);
   assert.equal(await page.evaluate(()=>window.fixtureWrites),0);
   if(scenario.history){
    // An explicit click is still the only thing that removes eligible history.
    await cleanup.click();
    await page.waitForFunction(()=>window.fixtureWrites===1);
    assert.equal(await page.evaluate(()=>window.fixtureWrites),1);
    assert.deepEqual(await stored(),[]);
    assert.equal(await input.inputValue(),'合成新事项');
    await add.click();
    await plan.getByRole('checkbox',{name:'合成新事项'}).waitFor();
    await page.reload();
    await plan.getByRole('checkbox',{name:'合成新事项'}).waitFor();
    assert.deepEqual((await stored()).map(t=>t.text),['合成新事项']);
   }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  console.log('desktop 1440',scenario,'passed');
  await page.close();
 }
 console.log('Chromium',browser.version());
}finally{await browser.close();}
