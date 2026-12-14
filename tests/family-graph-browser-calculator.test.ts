import {test} from 'node:test';
import assert from 'node:assert/strict';
import relationship from '../plugins/family-graph/vendor/relationship.min.mjs';
import {parseFamily,queryPair,memoizeCalculator} from '../plugins/family-graph/src/model.ts';
import {projectPedigree} from '../plugins/family-graph/src/pedigree.ts';
import {projectGraph} from '../plugins/family-graph/src/projection.ts';
const family=parseFamily({focus:'ego',people:[{id:'ego',name:'我',sex:'male'},{id:'dad',name:'虚构父亲',sex:'male'},{id:'grand',name:'虚构祖父',sex:'male'}],links:[{from:'dad',to:'ego',kind:'parent',parentType:'biological'},{from:'grand',to:'dad',kind:'parent',parentType:'biological'}]});
test('pinned browser calculator uses real relation and regional projection',()=>{
 const calc=memoizeCalculator(relationship),rows=projectPedigree(family,'ego',calc,'luzhou','yongchuan','all');
 const dad=rows.find(r=>r.id==='dad')!,grand=rows.find(r=>r.id==='grand')!;
 assert.ok(dad.titles.includes('爸爸'));assert.equal(dad.generation,1);
 assert.equal(grand.side,'pat');assert.equal(grand.generation,2);
 assert.ok(dad.comparison.left.some(x=>x.term==='老汉儿'));assert.ok(dad.comparison.right.some(x=>x.usage==='historical'));
 assert.ok(queryPair(family,'ego','dad',calc).reverse.titles.includes('儿子'));
});

import {calculateKinship,regionalKinship} from '../plugins/family-graph/src/kinship-calculator.ts';
test('standalone kinship calculator uses pinned forward/reverse calculation and regional evidence',()=>{
 const result=calculateKinship(['爸爸','爸爸'],1);
 assert.ok(result.forward.includes('爷爷'));assert.ok(result.reverse.includes('孙子'));assert.equal(result.generation,2);
 assert.ok(regionalKinship(['爸爸'],'luzhou').some(x=>x.term==='老汉儿'));
 assert.ok(regionalKinship(['爸爸'],'yongchuan').some(x=>x.usage==='historical'));
 assert.equal(calculateKinship([],0).forward.length,0);
 assert.throws(()=>calculateKinship(Array(13).fill('爸爸'),1));
});

import {siblingPatch} from '../plugins/family-graph/src/relative-entry.ts';
import {applyEdits} from '../plugins/family-graph/src/archive.ts';
test('sibling entry uses only explicitly selected recorded parents',()=>{const person={id:'sister',name:'虚构姐姐',sex:'female' as const,birthYear:1990};assert.throws(()=>siblingPatch(family,'ego',person,[],'biological'));assert.throws(()=>siblingPatch(family,'ego',person,['grand'],'biological'));const next=applyEdits(family,siblingPatch(family,'ego',person,['dad'],'biological'));assert.deepEqual(next.links.filter(l=>l.to==='sister').map(l=>l.from),['dad']);assert.equal(family.people.length,3);});

import {encodeFamily,decodeFamily} from '../plugins/family-graph/src/archive.ts';
test('family name, generation words and member notes survive validated archive round trips',()=>{
 const enriched=parseFamily({...family,title:'张氏家谱',generationWords:{'0':'明','1':'建'},people:family.people.map(p=>p.id==='ego'?{...p,note:'住在泸州，教师'}:p)});
 assert.equal(enriched.title,'张氏家谱');assert.equal(enriched.generationWords?.['0'],'明');assert.equal(enriched.people.find(p=>p.id==='ego')?.note,'住在泸州，教师');
 const changed=applyEdits(enriched,[{op:'set-family-title',title:'李氏家谱'},{op:'set-generation-word',generation:0,word:'永'},{op:'update-person',person:{...enriched.people[0],note:'重庆永川，教师'}}]);
 const roundTrip=decodeFamily(encodeFamily(changed));assert.equal(roundTrip.title,'李氏家谱');assert.equal(roundTrip.generationWords?.['0'],'永');assert.equal(roundTrip.people.find(p=>p.id==='ego')?.note,'重庆永川，教师');
 const cleared=applyEdits(roundTrip,[{op:'set-family-title',title:''},{op:'set-generation-word',generation:0,word:''}]);assert.equal(cleared.title,undefined);assert.deepEqual(cleared.generationWords,{'1':'建'});
 assert.throws(()=>parseFamily({...family,generationWords:{'13':'建'}}));assert.throws(()=>parseFamily({...family,generationWords:{'-0':'建'}}));assert.throws(()=>parseFamily({...family,title:'家'.repeat(41)}));assert.throws(()=>parseFamily({...family,people:family.people.map(p=>p.id==='ego'?{...p,note:'注'.repeat(121)}:p)}));
 const legacy=parseFamily({focus:'ego',people:[{id:'ego',name:'小明',sex:'unknown'}],links:[]});assert.equal(legacy.title,undefined);assert.equal(legacy.generationWords,undefined);assert.equal(legacy.people[0].note,undefined);
});

test('member notes participate in graph search and remain available as accessible node detail',()=>{const noted=parseFamily({...family,people:family.people.map(p=>p.id==='dad'?{...p,note:'泸州教师'}:p)});const graph=projectGraph(noted,{query:'教师'});assert.deepEqual(graph.nodes.map(n=>n.id).sort(),['dad','ego']);assert.equal(graph.nodes.find(n=>n.id==='dad')?.note,'泸州教师');});

import {kinshipPresets} from '../plugins/family-graph/src/kinship-calculator.ts';
test('multi-level presets include requested cousin paths, compute with the existing engine, and do not write family data',()=>{
 const paths=kinshipPresets.map(p=>p.chain.join('的'));assert.equal(new Set(paths).size,paths.length);assert.ok(paths.length>=200);
 for(const path of ['妈妈的姐姐的儿子','妈妈的姐姐的女儿','爸爸的弟弟的兄弟的儿子','爸爸的弟弟的儿子','妈妈的哥哥的儿子的老婆'])assert.ok(paths.includes(path),path);
 assert.ok(calculateKinship(['妈妈','姐姐','儿子'],1).forward.some(x=>x.includes('表')));
 assert.ok(calculateKinship(['妈妈','姐姐','女儿'],0).forward.some(x=>x.includes('表')));
 assert.ok(calculateKinship(['爸爸','弟弟','儿子'],1).forward.some(x=>x.includes('堂')));
 const generic=calculateKinship(['爸爸','弟弟','兄弟','儿子'],1);
 for(const variant of ['哥哥','弟弟'] as const){const explicit=calculateKinship(['爸爸','弟弟',variant,'儿子'],1);assert.ok(explicit.forward.every(x=>generic.forward.includes(x)));assert.ok(explicit.reverse.every(x=>generic.reverse.includes(x)));}
 assert.ok(generic.forward.length>0);assert.equal(calculateKinship(Array(7).fill('兄弟'),1).forward.length,0);assert.equal(family.people.length,3);
});


test('exact cousin routes preserve engine-specific titles and expose reciprocal common aliases',()=>{
 for(const parent of ['爸爸','妈妈'] as const)for(const sibling of ['哥哥','弟弟','姐姐','妹妹'] as const)for(const child of ['儿子','女儿'] as const)for(const sex of [0,1] as const){
  const chain=[parent,sibling,child] as const, prefix=parent==='爸爸'&&(sibling==='哥哥'||sibling==='弟弟')?'堂':'表';
  const result=calculateKinship(chain,sex),options={text:chain.join('的'),sex,type:'default' as const};
  assert.deepEqual(result.forward.slice(0,2),(child==='儿子'?['哥','弟']:['姐','妹']).map(s=>prefix+s));
  assert.deepEqual(result.reverse.slice(0,2),(sex===1?['哥','弟']:['姐','妹']).map(s=>prefix+s));
  assert.ok(relationship(options).every(t=>result.forward.includes(t)));
  assert.ok(relationship({...options,reverse:true}).every(t=>result.reverse.includes(t)));
  assert.equal(result.generation,0);
 }
});
