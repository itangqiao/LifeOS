import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyChanges,detectScope} from '../scripts/ci-scope.mjs';
const cases=[[[["M","docs/UI_GUIDELINES.md"]],"L1","docs"],[[["M","app/globals.css"]],"L1","visual"],[[["M","components/network-visuals.tsx"],["M","docs/HANDOFF.md"]],"L2","display"],[[["M","src/supervisor/filesystem.ts"]],"L3","full"],[[["M","app/globals.css"],["M","app/api/plugins/route.ts"]],"L3","full"],[[["D","app/globals.css"]],"L3","full"],[[["R100","components/network-visuals.tsx"]],"L3","full"],[[],"L3","full"],[[["M","new/file.tsx"]],"L3","full"],[[["M",".github/workflows/ci.yml"]],"L3","full"],[[["M","pnpm-lock.yaml"]],"L3","full"],[[["M","tests/webdeck-model.test.ts"]],"L3","full"]] as const;
for(const [entries,level,kind] of cases)test('CI scope '+JSON.stringify(entries),()=>{const result=classifyChanges(entries);assert.equal(result.level,level);assert.equal(result.kind,kind);});
test('manual, absent base and new branch use full CI',()=>{for(const [base,event] of [['','pull_request'],['0'.repeat(40),'push'],['a'.repeat(40),'workflow_dispatch']])assert.equal(detectScope(base,event).level,'L3');});
test('delivery live checks are scoped separately',()=>{assert.equal(classifyChanges([['M','docs/HANDOFF.md']]).delivery,false);assert.equal(classifyChanges([['M','components/plugin-delivery-center.tsx']]).delivery,true);});
