import test from 'node:test';
import assert from 'node:assert/strict';
import {removalNotice,removalScope} from '../src/modules/removal-scope.ts';

test('empty WebDeck plan distinguishes registration from database contents',()=>{
 const affected=['webdeck.bookmarks'];
 for(const choice of [null,'keep','purge'] as const){
  const copy=removalScope({affected,businessData:[]},choice);
  assert.match(copy.files,/没有可清除/);
  assert.match(copy.outside,/账号和收藏.*不会清除/);
 }
 const result=removalNotice({removed:affected,retained:[],purged:[]});
 assert.match(result,/未涉及专属业务文件/);
 assert.doesNotMatch(result,/保留数据：无|已清除/);
});
test('only owners in the plan are listed, even for a family archive without manifest resources',()=>{
 const plan={affected:['family.graph','demo.parent'],businessData:['family.graph']};
 assert.match(removalScope(plan,null).program,/demo.parent.*运行配置与缓存/);
 assert.match(removalScope(plan,'keep').files,/将保留.*家谱档案/);
 const purge=removalScope(plan,'purge');
 assert.match(purge.files,/永久清除.*家谱档案/);
 assert.doesNotMatch(purge.files,/demo.parent/);
 assert.doesNotMatch(removalScope({...plan,businessData:[]},'purge').files,/家谱档案/);
 assert.doesNotMatch(removalScope({...plan,businessData:[]},'keep').files,/家谱档案/);
});
test('completion uses only the returned file owners',()=>{
 const notice=removalNotice({removed:['demo.parent','family.graph'],retained:['family.graph'],purged:[]});
 assert.match(notice,/已保留专属业务文件：家谱档案/);
 assert.doesNotMatch(notice,/已清除/);
 assert.match(removalNotice({removed:['demo.app'],retained:[],purged:['demo.app']}),/已清除专属业务文件：demo.app/);
});
