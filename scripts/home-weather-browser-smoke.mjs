import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},colorScheme:'light'});
 await page.goto('http://127.0.0.1:43127/');
 // The dashboard no longer exposes the weather widget. Exercise the retained
 // endpoint from the same browser origin, with the actual upstream and no mock.
 assert.equal(await page.getByRole('region',{name:'天气',exact:true}).count(),0);
 const {status,result}=await page.evaluate(async()=>{
  const response=await fetch('/api/home-weather',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({city:'shenzhen'})});
  return {status:response.status,result:await response.json()};
 });
 assert.equal(status,200,'real provider must respond; no interception or fixture fallback');
 assert.equal(result.city,'shenzhen');assert.equal(result.days.length,3);assert.ok(Number.isFinite(result.temperature));
 console.log('Real browser to retained weather API to Open-Meteo: three-day response validated; no home widget.');
}finally{await browser.close();}
