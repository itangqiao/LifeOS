import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// Keep the existing dependency-free root CI command. Discover opted-in package tests.
const root=process.cwd();
const pluginRoot=join(root,'plugins');
const adopted=[] as string[];
for(const item of readdirSync(pluginRoot,{withFileTypes:true})){
 if(!item.isDirectory())continue;
 const dir=join(pluginRoot,item.name), manifest=join(dir,'package.json');
 if(!existsSync(manifest))continue;
 const pkg=JSON.parse(readFileSync(manifest,'utf8'));
 if(pkg.lifeos?.ownedTests!==true)continue;
 adopted.push(item.name);
 const names=readdirSync(join(dir,'tests')).filter(n=>n.endsWith('.test.ts')).sort();
 assert.ok(names.length,'opted-in plugin has no tests: '+item.name);
 for(const name of names)await import(pathToFileURL(join(dir,'tests',name)).href);
}

test('knowledge reading owns its feature files; transitional host adapters are explicit',()=>{
 assert.ok(adopted.includes('knowledge-reading'));
 const files=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
 const prefix='plugins/knowledge-reading/';
 const allowed=new Set(['app/api/knowledge-reading/route.ts','app/api/knowledge-reading/transcribe/route.ts','app/api/knowledge-reading/transcribe/[id]/route.ts','docs/workstreams/knowledge-reading.md']);
 const escaped=files.filter(p=>/knowledge-reading/.test(p)&&!p.startsWith(prefix)&&!allowed.has(p));
 assert.deepEqual(escaped,[]);
 const browser=readFileSync(join(root,prefix,'tests/browser.mjs'),'utf8');
 assert.ok(!browser.includes('tests/fixtures/knowledge-reading/'),'browser fixtures must move with their plugin');

 const dispatcher='src/server/http/plugin-dispatch.ts';
 const declaration=readFileSync(join(root,dispatcher),'utf8');
 const adapterMethods=[
 ['app/api/knowledge-reading/route.ts','notes','GET,POST','notes-http'],
 ['app/api/knowledge-reading/transcribe/route.ts','transcribe','GET,POST','transcribe-http'],
 ['app/api/knowledge-reading/transcribe/[id]/route.ts','task','GET,DELETE,POST','transcribe-task-http']];
 for(const [p,key,methods,target] of adapterMethods){
  const c=readFileSync(join(root,p),'utf8');
  assert.deepEqual(c.trim().split('\n'),[
   "import {pluginHttp} from '@/src/server/http/plugin-dispatch';",
   "export const runtime='nodejs';",
   'export const {'+methods+'}=pluginHttp.'+key+';'
  ],p);
  assert.ok(declaration.includes("const "+key+"=()=>import('@/plugins/knowledge-reading/server/"+target+"');"),p);
 }
 const allowedImports=new Set([dispatcher,'components/plugin-workspace.tsx','scripts/plugin-browser-smoke.mjs']);
 for(const p of files){
  if(p.startsWith(prefix)||p==='tests/plugin-owned.test.ts'||!(/\.[cm]?[jt]sx?$/.test(p)))continue;
  const c=readFileSync(join(root,p),'utf8');
  if(/(?:from\s*|import\s*\(\s*|import\s*)['"][^'"]*plugins\/knowledge-reading\//.test(c))assert.ok(allowedImports.has(p),'undeclared direct plugin import: '+p);
 }
});
