import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {inspectQuality} from '../plugins/family-graph/src/quality.ts';
import {projectGraph} from '../plugins/family-graph/src/projection.ts';
import {createLayoutCache} from '../plugins/family-graph/src/layout-cache.ts';
const family=parseFamily({focus:'a',people:[{id:'a',name:'同名',sex:'male',birthYear:1990},{id:'b',name:'父',sex:'male',birthYear:1995},{id:'c',name:'母',sex:'female',birthYear:1965},{id:'d',name:'第三位',sex:'unknown'},{id:'e',name:'同名',sex:'female',birthYear:1992}],links:[{from:'b',to:'a',kind:'parent',parentType:'biological'},{from:'c',to:'a',kind:'parent',parentType:'biological'},{from:'d',to:'a',kind:'parent',parentType:'biological'}]});
test('quality reports suspicious records and incomplete data without mutation',()=>{
 const before=JSON.stringify(family),q=inspectQuality(family);
 assert.equal(q.counts.review,2);
 for(const code of ['birth-order','multiple-biological-parents','birth-year-missing','same-name','disconnected'])assert.ok(q.issues.some(x=>x.code===code));
 assert.equal(JSON.stringify(family),before);
});
test('rank reports distinct recorded years and withholds tied years',()=>{
 const f=parseFamily({focus:'a',people:[{id:'a',name:'甲',sex:'male',birthYear:1990},{id:'b',name:'乙',sex:'female',birthYear:1992},{id:'p',name:'家长',sex:'unknown'}],links:[{from:'p',to:'a',kind:'parent',parentType:'biological'},{from:'p',to:'b',kind:'parent',parentType:'biological'}]});
 assert.deepEqual(inspectQuality(f).ranks[0].members.map(m=>m.position),[1,2]);
 const tied=parseFamily({...f,people:f.people.map(p=>p.id==='b'?{...p,birthYear:1990}:p)});
 assert.deepEqual(inspectQuality(tied).ranks[0].members.map(m=>m.position),[null,null]);
});
test('layout cache reuses anonymous topology while refreshing names and highlights',()=>{
 const f=parseFamily({focus:'a',people:[{id:'a',name:'甲',sex:'male'},{id:'b',name:'乙',sex:'female'}],links:[{from:'b',to:'a',kind:'parent'}]});
 let calls=0;const cache=createLayoutCache(()=>{calls++;return 'graph 1 3 3\nnode n0 1 1 1.8 .65 "" solid box black white\nnode n1 1 2 1.8 .65 "" solid box black white\nstop\n';},2);
 const first=cache.layout(projectGraph(f));first.nodes[0].x=999;
 const next=cache.layout(projectGraph(parseFamily({...f,people:f.people.map(p=>p.id==='a'?{...p,name:'新名'}:p)}),{selected:'b'}));
 assert.equal(calls,1);assert.equal(next.nodes[0].name,'新名');assert.notEqual(next.nodes[0].x,999);assert.equal(next.edges[0].highlighted,true);
 assert.deepEqual(cache.stats(),{hits:1,misses:1,size:1});
});
