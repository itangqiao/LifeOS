import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily,queryPair,derive} from '../plugins/family-graph/src/model.ts';
import {recordedSiblingGroups,siblingEvidence} from '../plugins/family-graph/src/siblings.ts';
import {familyDot} from '../plugins/family-graph/src/report.ts';
const people=[{id:'a',name:'甲',sex:'male',birthYear:2000},{id:'b',name:'乙',sex:'female',birthYear:1998},{id:'c',name:'丙',sex:'male',birthYear:2002},{id:'p',name:'父',sex:'male'},{id:'m',name:'母',sex:'female'},{id:'n',name:'另一位母亲',sex:'female'},{id:'s',name:'养父',sex:'male'},{id:'t',name:'继母',sex:'female'}];
const bio=(from:string,to:string)=>({from,to,kind:'parent',parentType:'biological'});
const raw={focus:'a',people,links:[bio('p','a'),bio('m','a'),bio('p','b'),bio('m','b'),bio('p','c'),bio('n','c'),{from:'s',to:'a',kind:'parent',parentType:'adoptive'},{from:'t',to:'a',kind:'parent',parentType:'step'}]};
const echo=({text}:{text:string})=>[text];
test('parent types are validated; legacy edges remain unspecified',()=>{
  assert.equal(parseFamily(raw).links[0].parentType,'biological');
  assert.throws(()=>parseFamily({...raw,links:[{from:'p',to:'a',kind:'parent',parentType:'other'}]}));
  assert.throws(()=>parseFamily({...raw,links:[{from:'p',to:'m',kind:'spouse',parentType:'biological'}]}));
  assert.equal(parseFamily({...raw,links:[{from:'p',to:'a',kind:'parent'}]}).links[0].parentType,undefined);
});
test('direct adoptive and step labels are explicit; deeper special paths remain uncertain',()=>{
  const f=parseFamily(raw);
  const no=()=>{throw Error('must not call standard calculator');};
  assert.deepEqual(queryPair(f,'a','s',no).forward.titles,['养父']);
  assert.deepEqual(queryPair(f,'a','s',no).reverse.titles,['养子']);
  assert.deepEqual(queryPair(f,'a','t',no).forward.titles,['继母']);
  const relation=derive(f,echo,'s')[0];
  assert.equal(relation.status,'resolved');
  assert.equal(derive({...f,focus:'s'},no,'p')[0].status,'uncertain');
  assert.match(familyDot(f),/养亲.*style=dotted/);
  assert.match(familyDot(f),/继亲.*style=dotted/);
});
test('full and half evidence require two explicit biological parents for both',()=>{
  const f=parseFamily(raw);
  assert.equal(siblingEvidence(f,'a','b').kind,'full');
  assert.equal(siblingEvidence(f,'a','c').kind,'half');
  assert.equal(siblingEvidence({...f,links:f.links.filter(l=>l.from!=='n')},'a','c').kind,'shared');
  assert.equal(siblingEvidence(f,'a','s').kind,'unconfirmed');
  assert.throws(()=>siblingEvidence(f,'a','a'));
});
test('rank within recorded parent group never invents order for missing or equal years',()=>{
  const f=parseFamily(raw);
  const g=recordedSiblingGroups(f).find(x=>x.parent.id==='p')!;
  assert.deepEqual(g.members.map(m=>[m.person.id,m.position]),[['b',1],['a',2],['c',3]]);
  const incomplete=parseFamily({...raw,people:people.map(p=>p.id==='b'?{...p,birthYear:2000}:p)});
  const h=recordedSiblingGroups(incomplete).find(x=>x.parent.id==='p')!;
  assert.equal(h.status,'incomplete');
  assert.ok(h.members.every(m=>m.position===null));
});
