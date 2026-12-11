import {test} from 'node:test';
import assert from 'node:assert/strict';
import relationship from '../plugins/family-graph/vendor/relationship.min.mjs';
import {parseFamily,queryPair,memoizeCalculator} from '../plugins/family-graph/src/model.ts';
import {projectPedigree} from '../plugins/family-graph/src/pedigree.ts';
const family=parseFamily({focus:'ego',people:[{id:'ego',name:'我',sex:'male'},{id:'dad',name:'虚构父亲',sex:'male'},{id:'grand',name:'虚构祖父',sex:'male'}],links:[{from:'dad',to:'ego',kind:'parent',parentType:'biological'},{from:'grand',to:'dad',kind:'parent',parentType:'biological'}]});
test('pinned browser calculator uses real relation and regional projection',()=>{
 const calc=memoizeCalculator(relationship),rows=projectPedigree(family,'ego',calc,'luzhou','yongchuan','all');
 const dad=rows.find(r=>r.id==='dad')!,grand=rows.find(r=>r.id==='grand')!;
 assert.ok(dad.titles.includes('爸爸'));assert.equal(dad.generation,1);
 assert.equal(grand.side,'pat');assert.equal(grand.generation,2);
 assert.ok(dad.comparison.left.some(x=>x.term==='老汉儿'));assert.ok(dad.comparison.right.some(x=>x.usage==='historical'));
 assert.ok(queryPair(family,'ego','dad',calc).reverse.titles.includes('儿子'));
});
