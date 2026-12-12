import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {publishLocalInbox} from '../plugins/ai-intelligence/src/local-inbox.ts';
import {buildDailyDigest} from '../plugins/ai-intelligence/src/daily-digest.ts';
import {makeProductAttempt} from '../plugins/ai-intelligence/src/product-history.ts';
import {fixtureWithChatGPT} from '../tests/fixtures/ai-release-fixture.ts';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const base='http://127.0.0.1:43127',root=process.env.LIFEOS_PLUGIN_HOME,id='ai.intelligence';
assert.ok(root&&process.argv[2]);
const m=new FilesystemSupervisor(root);
assert.equal((await fetch(base+'/api/intelligence-inbox')).status,403);
await m.install(await readFile(process.argv[2]));
await m.setEnabled(id,true,(await m.status()).token);
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto(base+'/apps/ai.intelligence/inbox');
 await page.getByText('首次实际日报入箱后显示记录。',{exact:true}).waitFor();
 const first=fixtureWithChatGPT();first.checkedAt='2026-12-10T01:00:00.000Z';
 const second=fixtureWithChatGPT();second.checkedAt='2026-12-10T17:00:00.000Z';
 if(second.chatgpt?.ok)second.chatgpt.value.notes[0].title='Native inbox browser fixture <script>safe</script>';
 const digest=buildDailyDigest('2026-12-11',[first,second].map(makeProductAttempt));assert.equal(digest.candidates.length,1);
 await mkdir(join(root,'.kernel-daily'),{mode:0o700});
 await publishLocalInbox(join(root,'.kernel-daily','inbox'),digest,true,()=>new Date('2026-12-11T03:00:00.000Z'));
 await page.getByRole('button',{name:'刷新收件箱'}).click();
 const record=page.getByText('Native inbox browser fixture <script>safe</script>',{exact:true});
 await record.waitFor();
 assert.equal(await page.locator('article script').count(),0);
 await page.getByRole('combobox',{name:'情报来源'}).selectOption('Codex');
 await page.getByText('没有符合条件的情报',{exact:true}).waitFor();
 await page.getByRole('combobox',{name:'情报来源'}).selectOption('ChatGPT');
 await page.getByRole('combobox',{name:'观测日期'}).selectOption('2026-12-11');
 await record.waitFor();
 await page.getByRole('textbox',{name:'搜索情报标题'}).fill('nonmatching');
 await page.getByText('没有符合条件的情报',{exact:true}).waitFor();
 await page.getByRole('textbox',{name:'搜索情报标题'}).fill('fixture');await record.waitFor();
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.equal((await fetch(base+'/api/intelligence-inbox?path=ignored')).status,400);
 // Exercise the history page with local archive responses only; never trigger collection.
 const history=await browser.newPage();
 const day='2026-12-11';
 let states=[];
 await history.route('**/api/intelligence-history',route=>{
  assert.equal(route.request().method(),'GET');
  if(!states)return route.fulfill({status:503,body:'private fixture diagnostic'});
  const sources=states.map((state,i)=>({source:['ChatGPT','Codex','OpenAI 模型'][i],state}));
  return route.fulfill({json:{today:day,day,days:[],reviews:{},facts:[],
   digest:{day,productAttempts:sources.length?1:0,membershipAttempts:0,sources,candidates:[],truncated:false}}});
 });
 const timeline=history.getByRole('region',{name:'原生 AI 情报工作区'});
 const refresh=async(next,message)=>{
  states=next;
  await timeline.getByRole('button',{name:'重新读取档案'}).click();
  await timeline.getByText(message,{exact:true}).waitFor();
 };
 for(const width of [1280,390]){
  await history.setViewportSize({width,height:844});
  states=[];
  await history.goto(base+'/apps/ai.intelligence/history');
  await timeline.getByText('当日暂无采集记录。请选择已有观测日。',{exact:true}).waitFor();
  await refresh(['unavailable','unavailable','not-collected'],'最近一次采集的来源均失败，无法确认是否有更新。');
  await refresh(['unavailable','unchanged'],'部分来源采集失败，当前没有可显示的情报。请查看当日各来源状态。');
  await refresh(['first'],'当日暂无变化候选。');
  await refresh(['unchanged','unchanged'],'已采集的来源未发现索引变化。');
  const search=timeline.getByLabel('搜索日报情报');
  await search.fill('no-match');
  await timeline.getByText('没有符合条件的情报。',{exact:true}).waitFor();
  await search.fill('');
  await refresh(null,'日报档案暂不可读取');
  assert.ok(!(await timeline.innerText()).includes('private fixture diagnostic'));
  await refresh(['unchanged'],'已采集的来源未发现索引变化。');
 }
 await history.close();
 console.log('AI history: no attempts, unavailable, partial, baseline, unchanged, filters and read recovery passed.');
 await m.setEnabled(id,false,(await m.status()).token);
 await page.getByRole('button',{name:'刷新收件箱'}).click();
 await page.getByRole('alert').filter({hasText:'AI 情报插件未启用'}).waitFor();
 assert.equal(await record.count(),0);
 assert.equal((await fetch(base+'/api/intelligence-inbox')).status,403);
 console.log('Native inbox: persisted fixture, filtering, mobile, safe text, fixed path and disable gate passed.');
}finally{
 await browser.close();
 const status=await m.status();if(status.statuses.some(s=>s.manifest.id===id&&s.desiredEnabled))await m.setEnabled(id,false,status.token);
 const plan=await m.plan(id);await m.uninstall(id,{token:plan.token,data:'keep'});
}
