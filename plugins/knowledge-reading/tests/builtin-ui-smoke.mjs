// Run from the repository root with the separately built UI directory as argv[2].
// Real Supervisor and browser. Synthetic archive reads; no transcription or customer data.
// The production installer stages the reviewed UI; only negative controls copy files by hand.
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {mkdtemp,rm,readFile,realpath,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {FilesystemSupervisor} from '../../../src/supervisor/filesystem.ts';
import {builtinUiResponse} from '../../../src/builtin-ui/delivery.ts';
import {stageBuiltinUi} from '../../../src/builtin-ui/stage.ts';
import {policy} from '../../../src/builtin-ui/policy.ts';
import {packDirectory} from '../../../packages/plugin-sdk/src/package.ts';
const require=createRequire(join(process.env.LIFEOS_BROWSER_TOOLS,'package.json'));
const {chromium}=require('playwright');
const ts=createRequire(import.meta.url)('typescript');
const files={};
for(const name of ['mount','policy'])files['/'+name+'.ts']=ts.transpileModule(await readFile('src/builtin-ui/'+name+'.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
files['/host.js']="import {attachBuiltinUi} from './mount.ts'; window.mount=()=>window.detach=attachBuiltinUi(document.querySelector('main'),window.revision,()=>document.body.dataset.failed='yes');window.mount();";
const root=process.env.LIFEOS_PLUGIN_HOME=await mkdtemp(join(tmpdir(),'ui-fixture-'));
const store=new FilesystemSupervisor(root);
const installed=join(root,'installed',createHash('sha256').update(policy.id).digest('hex'));
const release=await realpath(process.argv[2]);
const enable=async enabled=>store.setEnabled(policy.id,enabled,(await store.status()).token);
const install=async()=>{const {token,sha256}=await store.readingBuiltinDetails();await store.installBuiltinReading(token,sha256);};
const uninstall=async()=>store.uninstall(policy.id,{data:'keep',token:(await store.plan(policy.id)).token});
const key=async()=>(await store.status()).statuses.find(r=>r.manifest.id===policy.id)?.activationRevision??'0'.repeat(64);
const check=async (status,site='same-origin',dest='script',path=policy.script.url,suffix=undefined)=>{

 const reply=await builtinUiResponse(new Request('http://127.0.0.1'+path+(suffix??'?activationRevision='+await key()),{headers:{host:'127.0.0.1','sec-fetch-site':site,'sec-fetch-dest':dest}}));
 assert.equal(reply.status,status);assert.match(reply.headers.get('cache-control'),/no-store/);
};
let browser,server,reads=0;
try{
await check(403);await check(403,'cross-site');await check(403,'same-origin','empty');await check(404,'same-origin','script','/api/builtin-ui/v1/reading/other.js');
await store.install(Buffer.from(JSON.stringify(await packDirectory('plugins/knowledge-reading/host-package'))),(await store.status()).token);
await stageBuiltinUi(release,installed);await enable(true);await check(404);await enable(false);await uninstall();
await install();await check(403);await enable(true);await check(200);
server=createServer(async(req,res)=>{
 const path=req.url;
 res.setHeader('Cache-Control','no-store');
 if(path==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'");return res.end('<!doctype html><main></main><script type="module" src="/host.js"></script>');}
 if(Object.hasOwn(files,path)){res.setHeader('Content-Type','text/javascript');return res.end(path==='/host.js'?'window.revision='+JSON.stringify(await key())+';'+files[path]:files[path]);}
 if(path.startsWith('/api/builtin-ui/')){
 const reply=await builtinUiResponse(new Request('http://'+req.headers.host+path,{headers:req.headers,method:req.method}));
 console.log(path,reply.status);res.writeHead(reply.status,Object.fromEntries(reply.headers));return res.end(Buffer.from(await reply.arrayBuffer()));
 }
 if(req.headers['sec-fetch-site']==='same-origin'&&req.headers['x-lifeos-reading']==='1'&&req.method==='GET'&&['/api/knowledge-reading','/api/knowledge-reading/transcribe'].includes(path)){
 reads++;res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(path.endsWith('transcribe')?{task:null}:{revision:'test',rows:[]}));
 }
 res.writeHead(404);res.end();
});
server.listen(0,'127.0.0.1');await once(server,'listening');
browser=await chromium.launch({executablePath:process.env.LIFEOS_TEST_CHROME});
const p=await browser.newPage();p.setDefaultTimeout(4000);
p.on('pageerror',e=>console.error(e));p.on('console',e=>console.log(e.text().slice(0,180)));
await p.goto('http://127.0.0.1:'+server.address().port);
const click=()=>p.getByRole('button',{name:'添加链接'}).click();
await click();assert.equal(reads,2);
assert.equal(await p.evaluate(()=>{try{window.mount()}catch{return true}}),true);
const prior=await key();await enable(false);await p.evaluate(()=>window.detach());await check(403);
assert.equal(await p.locator('main>*').count(),0);
await enable(true);await check(409,'same-origin','script',policy.script.url,'?activationRevision='+prior);
for(const suffix of ['', '?activationRevision=invalid','?activationRevision='+prior+'&activationRevision='+prior])
 await check(400,'same-origin','script',policy.script.url,suffix);
await p.evaluate(v=>{window.revision=v;window.mount();window.detach()},await key());
await p.evaluate(()=>{window.mount()});await click();assert.equal(reads,4);
await p.evaluate(()=>window.detach());await enable(false);await uninstall();await check(403);
await assert.rejects(stat(installed),{code:'ENOENT'});
await install();await enable(true);await p.reload();await click();assert.equal(reads,6);
await p.evaluate(()=>window.detach());
const file=join(installed,'ui','ui.js'),raw=await readFile(file);raw[0]^=1;await writeFile(file,raw);
await check(404);await p.reload();await p.locator('body[data-failed=yes]').waitFor({state:'attached'});assert.equal(reads,6);
console.log('PASS',browser.version(),reads);
}finally{await browser?.close();server?.close();await rm(root,{recursive:true,force:true});}
