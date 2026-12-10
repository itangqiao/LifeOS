import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {projectGraph} from '../plugins/family-graph/src/projection.ts';
import {layoutDot,parseLayout} from '../plugins/family-graph/src/layout.ts';
import {createWorkbench} from '../plugins/family-graph/src/workbench.ts';
const family=parseFamily({focus:'a',people:[{id:'a',name:'隐私示例',sex:'male'},{id:'b',name:'示例乙',sex:'female'}],links:[{from:'b',to:'a',kind:'parent'}]});
test('Graphviz layout uses anonymous IDs and transforms plain geometry',()=>{
 const graph=projectGraph(family);const dot=layoutDot(graph);assert.ok(!dot.includes('隐私示例'));assert.match(dot,/n1 -> n0/);
 const p=parseLayout(graph,'graph 1 3 3\nnode n0 1 1 1.8 .65 "" solid box black white\nnode n1 1 2 1.8 .65 "" solid box black white\nstop\n');
 assert.equal(p.nodes.length,2);assert.ok(p.nodes[1].y<p.nodes[0].y);
 assert.throws(()=>parseLayout(graph,'graph 1 3 3\nnode n0 1 1 1.8 .65\nstop'));
 assert.throws(()=>parseLayout(graph,'graph 1 999 3\nstop'));
});
test('workbench pair and preview preserve source, rejects stale in-memory apply',()=>{
 const w=createWorkbench(family,({text})=>[text]);const rev=w.view().revision;
 assert.equal(w.pair('a','b').forward.titles[0],'妈妈');
 const patch=[{op:'update-person',person:{id:'a',name:'更新示例',sex:'male'}}];
 assert.equal(w.preview(rev,patch).changed,true);assert.equal(w.members()[0].name,'隐私示例');
 w.applyInMemory(rev,patch);assert.equal(w.members()[0].name,'更新示例');assert.equal(family.people[0].name,'隐私示例');
 assert.throws(()=>w.applyInMemory(rev,patch),/stale/);
});
