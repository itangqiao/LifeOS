import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyChanges,detectScope} from '../scripts/ci-scope.mjs';
const cases=[[[["M","docs/UI_GUIDELINES.md"]],"L1","docs"],[[["M","app/globals.css"]],"L1","visual"],[[["M","plugins/network-diagnostics/ui/network-visuals.tsx"],["M","docs/HANDOFF.md"]],"L2","display"],[[["M","src/supervisor/filesystem.ts"]],"L3","full"],[[["M","app/globals.css"],["M","app/api/plugins/route.ts"]],"L3","full"],[[["D","app/globals.css"]],"L3","full"],[[["R100","plugins/network-diagnostics/ui/network-visuals.tsx"]],"L3","full"],[[],"L3","full"],[[["M","new/file.tsx"]],"L3","full"],[[["M",".github/workflows/ci.yml"]],"L3","full"],[[["M","pnpm-lock.yaml"]],"L3","full"],[[["M","tests/webdeck-model.test.ts"]],"L3","full"]] as const;
for(const [entries,level,kind] of cases)test('CI scope '+JSON.stringify(entries),()=>{const result=classifyChanges(entries);assert.equal(result.level,level);assert.equal(result.kind,kind);});
test('manual, absent base and new branch use full CI',()=>{for(const [base,event] of [['','pull_request'],['0'.repeat(40),'push'],['a'.repeat(40),'workflow_dispatch']])assert.equal(detectScope(base,event).level,'L3');});
test('delivery live checks are scoped separately',()=>{assert.equal(classifyChanges([['M','docs/HANDOFF.md']]).delivery,false);assert.equal(classifyChanges([['M','src/features/plugin-management/components/plugin-delivery-center.tsx']]).delivery,true);});

import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

test('real git diff and workflow output cover L1/L2/L3 without remote writes',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'lifeos-ci-scope-'));
 const script=fileURLToPath(new URL('../scripts/ci-scope.mjs',import.meta.url));
 const git=(...args:string[])=>execFileSync('git',['-c','user.name=CI Fixture','-c','user.email=fixture@example.invalid',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 const write=(path:string,value:string)=>{const target=join(cwd,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,value);};
 try{
  git('init','-q');write('AGENTS.md','base');write('app/globals.css','base');write('plugins/network-diagnostics/ui/network-visuals.tsx','base');write('app/api/plugins/route.ts','base');git('add','.');git('commit','-qm','base');const base=git('rev-parse','HEAD');
  const cases=[['AGENTS.md','L1','docs'],['app/globals.css','L1','visual'],['plugins/network-diagnostics/ui/network-visuals.tsx','L2','display'],['app/api/plugins/route.ts','L3','full']] as const;
  const check=(level:string,kind:string,event='pull_request',ref=base)=>{const out=join(cwd,'.scope-output');writeFileSync(out,'');execFileSync(process.execPath,[script],{cwd,env:{...process.env,GITHUB_OUTPUT:out,LIFEOS_CI_BASE:ref,GITHUB_EVENT_NAME:event},stdio:'pipe'});const actual=Object.fromEntries(readFileSync(out,'utf8').trim().split('\n').map(l=>l.split('=')));assert.equal(actual.level,level);assert.equal(actual.kind,kind);};
  for(const [path,level,kind] of cases){git('reset','--hard',base);write(path,'changed');git('add',path);git('commit','-qm','change');check(level,kind);check('L3','full','workflow_dispatch');}
  git('reset','--hard',base);git('rm','app/globals.css');git('commit','-qm','delete');check('L3','full');check('L3','full','pull_request','f'.repeat(40));
 }finally{rmSync(cwd,{recursive:true,force:true});}
});

test('migrated plugin styles retain visual checks and retired paths fall back to full CI',()=>{
 for(const name of ['plugin-delivery-center','plugin-lifecycle','plugin-workspace']){
  const css=name+'.module.css';
  assert.equal(classifyChanges([['M','src/features/plugin-management/components/'+css]]).kind,'visual');
  assert.equal(classifyChanges([['M','components/'+css]]).level,'L3');
 }
});

test('network UI scope follows the plugin while retired paths fail closed',()=>{
 const ui='plugins/network-diagnostics/ui/';
 for(const file of ['network-visuals.tsx','network-region-evidence.tsx','network-visuals.module.css']){
  assert.equal(classifyChanges([['M',ui+file]]).level,file.endsWith('.css')?'L1':'L2');
  assert.equal(classifyChanges([['M','components/'+file]]).level,'L3');
 }
 assert.equal(classifyChanges([['M',ui+'network-product-workspace.tsx']]).level,'L3');
});
