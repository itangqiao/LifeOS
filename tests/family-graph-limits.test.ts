import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily,derive,memoizeCalculator} from '../plugins/family-graph/src/model.ts';
const person=(i:number)=>({id:'p'+i,name:'虚构'+i,sex:'male'});
test('member and link limits, 12-step traversal and 16-route cap',()=>{
  const people=Array.from({length:80},(_,i)=>person(i));
  const links=Array.from({length:79},(_,i)=>({from:'p'+i,to:'p'+(i+1),kind:'parent'}));
  const f=parseFamily({focus:'p0',people,links});
  const r=derive(f,()=>['候选']);
  assert.equal(r[12].status,'resolved');
  assert.equal(r[13].status,'disconnected');
  assert.throws(()=>parseFamily({...f,people:[...people,person(80)]}));
  assert.throws(()=>parseFamily({...f,links:Array.from({length:161},()=>links[0])}));
  const many={focus:'p0',people:people.slice(0,20),links:Array.from({length:18},(_,i)=>[{from:'p0',to:'p'+(i+1),kind:'parent'},{from:'p'+(i+1),to:'p19',kind:'parent'}]).flat()};
  let calls=0;
  const result=derive(parseFamily(many),()=>{calls++;return ['候选'];},'p19')[0];
  assert.equal(calls,16);assert.equal(result.status,'uncertain');
});
test('memoization is bounded by distinct query key and isolates returned arrays',()=>{
  let calls=0;const cached=memoizeCalculator(()=>{calls++;return ['候选'];});
  const q={text:'爸爸',sex:1,type:'default' as const};
  cached(q).push('mutation');
  assert.deepEqual(cached(q),['候选']);assert.equal(calls,1);
  cached({...q,sex:0});assert.equal(calls,2);
  assert.throws(()=>memoizeCalculator(()=>Array(101).fill('候选'))(q));
});
test('aggregate title candidates are bounded and ambiguity is retained',()=>{
  const f=parseFamily({focus:'p0',people:[person(0),person(1),{...person(2),sex:'female'},person(3)],links:[{from:'p1',to:'p0',kind:'parent'},{from:'p2',to:'p0',kind:'parent'},{from:'p3',to:'p1',kind:'parent'},{from:'p3',to:'p2',kind:'parent'}]});
  const r=derive(f,({text})=>Array.from({length:100},(_,i)=>text+i),'p3')[0];
  assert.equal(r.titles.length,100);assert.equal(r.status,'uncertain');
});
