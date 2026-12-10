import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {projectGraph} from '../plugins/family-graph/src/projection.ts';
import {archiveRevision,previewEdits} from '../plugins/family-graph/src/edit-preview.ts';
const family=parseFamily({focus:'a',people:[{id:'a',name:'示例本人',sex:'male'},{id:'b',name:'示例母亲',sex:'female'},{id:'c',name:'示例外祖父',sex:'male',localTitle:'外公'},{id:'d',name:'独立成员',sex:'unknown'}],links:[{from:'b',to:'a',kind:'parent'},{from:'c',to:'b',kind:'parent'}]});
test('search keeps connected context, highlights only witness edges, preserves source',()=>{
  const g=projectGraph(family,{query:'外公',selected:'c'});
  assert.deepEqual(g.nodes.map(n=>[n.id,n.role]),[['a','focus'],['b','context'],['c','match']]);
  assert.deepEqual(g.route.nodes,['a','b','c']);
  assert.equal(g.edges.filter(e=>e.highlighted).length,2);
  assert.equal(g.matched,1);assert.equal(g.omitted,1);
  assert.equal(family.people.length,4);
  assert.equal(projectGraph(family,{focus:'b',query:'外公'}).matched,0);
});
test('depth and selection keep explicit route; disconnected selection has no fabricated edges',()=>{
  const limited=projectGraph(family,{depth:1});
  assert.deepEqual(limited.nodes.map(n=>n.id),['a','b']);
  const selected=projectGraph(family,{depth:0,selected:'c'});
  assert.equal(selected.nodes.length,3);
  assert.equal(selected.route.status,'connected');
  const disconnected=projectGraph(family,{depth:0,selected:'d'});
  assert.equal(disconnected.route.status,'disconnected');
  assert.deepEqual(disconnected.nodes.map(n=>n.id),['a','d']);
  assert.equal(disconnected.edges.length,0);
  assert.equal(projectGraph(family,{selected:'a'}).route.status,'self');
  assert.throws(()=>projectGraph(family,{selected:'missing'}));
  assert.throws(()=>projectGraph(family,{depth:13}));
});
test('equal-length routes have deterministic ID-ordered witness without modifying edge direction',()=>{
  const f=parseFamily({focus:'a',people:['a','b','c','d'].map(id=>({id,name:id,sex:'male'})),links:[{from:'c',to:'a',kind:'parent'},{from:'b',to:'a',kind:'parent'},{from:'d',to:'c',kind:'parent'},{from:'d',to:'b',kind:'parent'}]});
  const x=projectGraph(f,{selected:'d'}),y=projectGraph({...f,links:[...f.links].reverse()},{selected:'d'});
  assert.deepEqual(x.route,y.route);assert.deepEqual(x.route.nodes,['a','b','d']);
  assert.ok(x.edges.some(e=>e.highlighted&&e.from==='b'&&e.to==='a'));
});
test('edit preview validates current revision, reports changes, keeps source untouched',()=>{
  const rev=archiveRevision(family);
  const patch=[{op:'add-person',person:{id:'e',name:'新增成员',sex:'unknown'}},{op:'add-link',link:{from:'b',to:'e',kind:'parent'}}];
  const p=previewEdits(family,rev,patch);
  assert.equal(p.changed,true);assert.equal(p.counts.peopleAfter,5);assert.equal(p.counts.linksAfter,3);
  assert.equal(family.people.length,4);assert.equal(archiveRevision(family),rev);
  assert.throws(()=>previewEdits(p.next,rev,patch),/stale/);
  assert.throws(()=>previewEdits(family,rev,[{op:'remove-person',id:'b'}]));
  assert.equal(previewEdits(family,rev,[{op:'set-focus',id:'a'}]).changed,false);
});
