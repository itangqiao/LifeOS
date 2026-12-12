import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const {chromium}=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'))('playwright');
const origin='http://127.0.0.1:'+(process.env.LIFEOS_FIXTURE_PORT||3000);
const browser=await chromium.launch({headless:true,executablePath:process.env.LIFEOS_FIXTURE_CHROMIUM});
try {
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  const manifest={apiVersion:1,resources:[],capabilities:[],id:'demo.fixture',name:'示例',version:'1.0.0',kind:'native',dependencies:[],entrypoints:{ui:'dist/index.html'}};
  let selected,live,mode,writes;
  const unexpected=[];
  await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(req.method()==='GET'){
      if(url.pathname==='/api/plugins'&&!url.search){
        if(live===null)return route.fulfill({status:503,json:{}});
        return route.fulfill({json:{token:live?.id||'empty',plugins:live?[live]:[],
          statuses:live?[{manifest:live,effective:false,desiredEnabled:false,blockedBy:[]}]:[]}});
      }
      if(url.pathname.startsWith('/api/'))return route.fulfill({status:404,json:{}});
      return route.continue();
    }
    if(req.method()==='POST'&&url.pathname==='/api/plugins'){
      if(url.search==='?action=inspect'){
        selected={...manifest,id:req.postData()};
        return route.fulfill({json:{manifest:selected,files:1,bytes:12,sha256:createHash('sha256').update(req.postDataBuffer()).digest('hex')}});
      }
      if(url.search==='?action=install'){
        writes++;
        live=selected;
        if(mode==='other')live={...manifest,id:'demo.other'};
        if(mode==='unknown')live=null;
        if(mode==='version')live={...manifest,version:'2.0.0'};
        if(mode==='lost'||mode==='unknown')return route.abort('connectionreset');
        if(mode==='other')return route.fulfill({status:503,json:{error:'模拟失败'}});
        return route.fulfill({status:201,json:{id:mode==='wrong'?'demo.other':selected.id,installed:true,restoredData:false}});
      }
    }
    unexpected.push(url.pathname);
    return route.abort();
  });
  const file=page.locator('input[type=file]');
  const submit=page.getByRole('button',{name:'确认安装文件'});
  const choose=async id=>{
    await file.setInputFiles({name:id+'.lifeos-plugin',mimeType:'application/octet-stream',buffer:Buffer.from(id)});
    await page.getByRole('button',{name:'检查安装包'}).click();
    await submit.waitFor();
  };
  for(mode of ['lost','other','unknown','wrong','version','normal']){
    live=undefined;writes=0;
    await page.goto(origin+'/plugins');
    await page.locator('#installed-plugins table').waitFor();
    await choose(manifest.id);
    await submit.click();
    if(mode==='normal'){
      await page.getByText('已安装 demo.fixture').waitFor();
      assert.equal(await file.inputValue(),'');
    }else{
      if(mode==='unknown'){
        await page.getByText('安装结果尚未核实').waitFor();
        assert(await submit.isDisabled());
        live=manifest;
        await page.getByRole('button',{name:'刷新',exact:true}).click();
      }
      if(mode==='other'){
        await page.getByText('模拟失败').waitFor();
        assert(await submit.isEnabled());
      }else{
        await page.getByText('列表中已有 demo.fixture').waitFor();
        assert(await submit.isDisabled());
        await submit.dispatchEvent('click');
      }
      assert((await file.inputValue()).endsWith('demo.fixture.lifeos-plugin'));
      assert.equal(await page.getByText('已安装 demo.fixture').count(),0);
      if(mode==='lost'){
        await choose('demo.second');
        assert(await submit.isEnabled());
      }
    }
    assert.equal(writes,1);
    assert.deepEqual(unexpected,[]);
    console.log('PASS',mode);
  }
}finally{await browser.close();}
