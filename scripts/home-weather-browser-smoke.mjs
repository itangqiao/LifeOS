import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 await page.goto('http://127.0.0.1:43127/');
 const weather=page.getByRole('region',{name:'天气',exact:true});
 await weather.getByRole('combobox',{name:'天气城市'}).selectOption('shenzhen');
 const reply=page.waitForResponse(r=>r.url().endsWith('/api/home-weather')&&r.request().method()==='POST');
 await weather.getByRole('button',{name:'查询天气'}).click();
 const r=await reply;console.log('Live Open-Meteo via application HTTP status:',r.status());assert.equal(r.status(),200,'real provider must respond; no interception or fixture fallback');
 const result=await r.json();assert.equal(result.city,'shenzhen');assert.equal(result.days.length,3);assert.ok(Number.isFinite(result.temperature));await weather.locator('.life-weather-days').waitFor();assert.equal(await weather.locator('.life-weather-days>div').count(),3);
 if(process.env.LIFEOS_VISUAL_DIR)await page.screenshot({path:join(process.env.LIFEOS_VISUAL_DIR,'home-live-weather.png'),fullPage:true,animations:'disabled'});
 console.log('Real browser to local route to Open-Meteo: three-day weather rendered.');
}finally{await browser.close();}
