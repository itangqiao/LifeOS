import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily,derive,changeFocus,queryPair} from '../plugins/family-graph/src/model.ts';
const raw={focus:'me',people:[
{id:'me',name:'示例本人',sex:'male',birthYear:1995},
{id:'dad',name:'示例父亲',sex:'male',birthYear:1970,localTitle:'老汉儿'},
{id:'bro',name:'示例哥哥',sex:'male',birthYear:1990,localTitle:'大哥'},
{id:'sis',name:'示例妹妹',sex:'female',birthYear:2000},
{id:'step',name:'示例配偶',sex:'female'},
{id:'other',name:'示例其他',sex:'unknown'}],links:[
{from:'dad',to:'me',kind:'parent'},{from:'dad',to:'bro',kind:'parent'},
{from:'dad',to:'sis',kind:'parent'},{from:'dad',to:'step',kind:'spouse'}]};
const echo=({text}:{text:string})=>[text];
test('pair query uses both viewpoints and keeps original family labels only for original focus',()=>{
  const family=parseFamily(raw);
  const result=queryPair(family,'me','bro',echo);
  assert.deepEqual(result.forward.titles,['哥哥']);
  assert.deepEqual(result.reverse.titles,['弟弟']);
  assert.equal(result.forward.person.localTitle,'大哥');
  assert.equal(result.reverse.person.localTitle,undefined);
  assert.equal(family.people.find(p=>p.id==='bro')!.localTitle,'大哥');
  assert.deepEqual(queryPair(family,'me','sis',echo).forward.titles,['妹妹']);
  assert.equal(queryPair(family,'me','me',echo).forward.status,'self');
});
test('missing or equal birth years preserve the original calculator chain',()=>{
  const family=parseFamily({...raw,people:raw.people.map(p=>p.id==='bro'?{...p,birthYear:1995}:p)});
  assert.deepEqual(derive(family,()=>['哥哥','弟弟'],'bro')[0].status,'uncertain');
  assert.deepEqual(derive(family,echo,'bro')[0].titles,['爸爸的儿子']);
});
test('explicit graph does not turn a parent spouse into a parent or spouse child into own child',()=>{
  const family=parseFamily(raw);
  const forward=queryPair(family,'me','step',()=>['妈妈']);
  assert.equal(forward.forward.status,'uncertain');
  assert.deepEqual(forward.forward.titles,[]);
  assert.equal(forward.reverse.status,'uncertain');
  assert.deepEqual(forward.reverse.titles,[]);
});
test('focus validates IDs and does not mutate input; years and unknown target validated',()=>{
  const family=parseFamily(raw);
  assert.throws(()=>changeFocus(family,'missing'));
  assert.throws(()=>derive(family,echo,'missing'));
  assert.throws(()=>parseFamily({...raw,people:raw.people.map(p=>({...p,birthYear:1.5}))}));
  assert.equal(changeFocus(family,'dad').people.find(p=>p.id==='bro')!.localTitle,undefined);
  assert.equal(queryPair(family,'other','me',echo).forward.status,'disconnected');
});
