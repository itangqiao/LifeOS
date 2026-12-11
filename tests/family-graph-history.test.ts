import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {createWorkbench} from '../plugins/family-graph/src/workbench.ts';
const original=parseFamily({focus:'a',people:[{id:'a',name:'本人',sex:'male'},{id:'b',name:'母亲',sex:'female'}],links:[{from:'b',to:'a',kind:'parent'}]});
const create=()=>createWorkbench(original,({text})=>[text]);
const rename=(name:string)=>[{op:'update-person',person:{id:'a',name,sex:'male'}}];
test('undo/redo uses monotonic revision, rejects stale and ABA edits',()=>{
 const w=create(),r0=w.view().revision;
 const r1=w.applyInMemory(r0,rename('新名')).revision;
 const r2=w.undo(r1).revision;
 assert.notEqual(r2,r0);assert.equal(w.members()[0].name,'本人');
 assert.throws(()=>w.applyInMemory(r0,rename('旧请求')),/stale/);
 const r3=w.redo(r2).revision;assert.notEqual(r3,r1);assert.equal(w.members()[0].name,'新名');
 assert.throws(()=>w.undo(r2),/stale/);
});
test('history is bounded, new edit clears redo, failed/no-op edits preserve history',()=>{
 const w=create();
 for(let i=0;i<25;i++)w.applyInMemory(w.view().revision,rename('新名'+i));
 assert.equal(w.view().history.undo,20);
 w.undo(w.view().revision);
 const before=w.view();
 assert.throws(()=>w.applyInMemory(before.revision,[{op:'remove-person',id:'b'}]));
 assert.deepEqual(w.view().history,before.history);
 w.applyInMemory(before.revision,rename(w.members()[0].name));
 assert.equal(w.view().revision,before.revision);assert.equal(w.view().history.redo,1);
 w.applyInMemory(before.revision,rename('新分支'));assert.equal(w.view().history.redo,0);
});
test('explicit member/relationship/title lifecycle and archive focus',()=>{
 const w=create();const apply=(patch:unknown)=>w.applyInMemory(w.view().revision,patch);
 apply([{op:'add-person',person:{id:'c',name:'新增',sex:'female'}},{op:'add-link',link:{from:'b',to:'c',kind:'parent',parentType:'biological'}},{op:'set-title',from:'a',to:'c',title:'家妹'}]);
 assert.equal(w.pair('a','c').forward.person.localTitle,'家妹');
 assert.throws(()=>apply([{op:'remove-person',id:'c'}]));
 apply([{op:'set-focus',id:'c'}]);assert.equal(w.records().focus,'c');
 apply([{op:'set-focus',id:'a'},{op:'remove-title',from:'a',to:'c'},{op:'remove-link',from:'b',to:'c'},{op:'remove-person',id:'c'}]);
 assert.equal(w.members().length,2);assert.equal(w.records().titles.length,0);
 w.undo(w.view().revision);assert.equal(w.members().length,3);assert.equal(w.records().focus,'c');
 assert.equal(original.people.length,2);
});
