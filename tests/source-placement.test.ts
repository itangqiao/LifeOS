import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {basename,dirname,join,relative,resolve,sep} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const path=(file:string)=>resolve(root,file);
const portable=(file:string)=>relative(root,file).split(sep).join('/');
const files=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
 if(entry.name==='.DS_Store')return [];
 const child=join(dir,entry.name);
 return entry.isDirectory()?files(child):[child];
});

test('App Router directory contains only route conventions and app styles',()=>{
 const accepted=/^(?:(?:page|layout|loading|error|global-error|not-found|default|template|route|forbidden|unauthorized)\.(?:ts|tsx|js|jsx)|(?:opengraph-image|twitter-image|icon|apple-icon|favicon|manifest|robots|sitemap)\.(?:ts|tsx|js|jsx|ico|png|jpe?g|svg|webmanifest|json|txt|xml)|globals\.css)$/;
 assert.deepEqual(files(path('app')).filter(file=>!accepted.test(basename(file))).map(portable),[]);
});

test('feature source sits under a real role; React hooks use use-*.ts',()=>{
 const roles=new Set(['components','api','hooks','model','store','lib','styles']);
 for(const file of files(path('src/features'))){
  const [, , domain,role,...rest]=portable(file).split('/');
  assert.ok(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(domain)&&roles.has(role)&&rest.length,portable(file));
  if(role==='hooks')assert.match(basename(file),/^use-[a-z0-9]+(?:-[a-z0-9]+)*\.ts$/,portable(file));
  if(/\.tsx$/.test(file))assert.equal(role,'components',portable(file));
 }
});

test('root components cannot grow outside known compatibility or active migration files',()=>{
 const pending=new Set(`app-install-guide intelligence-inbox intelligence-product family-product-workspace kernel-schedule-settings kernel-tasks managed-tools network-product-workspace network-product network-visuals network-region-evidence plugin-apps plugin-center plugin-delivery-center plugin-lifecycle-details plugin-workspace product-shell product-ui removal-status runtime-approvals runtime-runs unified-catalog webdeck-entry webdeck-readiness webdeck-service-controls`.split(' ').map(x=>x+'.tsx'));
 for(const css of ['network-visuals','plugin-delivery-center','plugin-lifecycle','plugin-workspace'])pending.add(css+'.module.css');
 assert.deepEqual(files(path('components')).map(file=>relative(path('components'),file)).filter(file=>!pending.has(file)),[]);
});

test('generic shared UI depends on neither features nor server internals',()=>{
 const banned=/^(?:src\/(?:features|modules|server|supervisor)|plugins|app|components)\//;
 for(const file of files(path('src/components')).filter(file=>/\.[cm]?[jt]sx?$/.test(file))){
  const source=readFileSync(file,'utf8');
  const imports=source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"]([^'"]+)['"]/g);
  for(const [,spec] of imports){
   const target=spec.startsWith('@/')?spec.slice(2):spec.startsWith('.')?portable(resolve(dirname(file),spec)):'';
   assert.ok(!banned.test(target),`${portable(file)} -> ${spec}`);
  }
 }
});

test('no Finder metadata can enter the Git index',()=>{
 const tracked=String(execFileSync('git',['ls-files','-z'],{cwd:root,maxBuffer:16*1024*1024}));
 assert.deepEqual(tracked.split('\0').filter(file=>file.split('/').at(-1)==='.DS_Store'),[]);
});
