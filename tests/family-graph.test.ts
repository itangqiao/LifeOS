import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFamily, derive } from '../plugins/family-graph/src/model.ts';
import { familyDot, buildFamilyPackage } from '../plugins/family-graph/src/report.ts';
import { readFileSync } from 'node:fs';
const raw={focus:'me',people:[{id:'me',name:'示例',sex:'male'},{id:'dad',name:'父亲',sex:'male'},{id:'mom',name:'母亲',sex:'female'},{id:'other',name:'其他',sex:'unknown'}],links:[{from:'dad',to:'me',kind:'parent'},{from:'mom',to:'me',kind:'parent'},{from:'dad',to:'mom',kind:'spouse'}]};
test('valid family and explicit paths; disconnected person is visible',()=>{
  const result=derive(parseFamily(raw),({text,sex})=>{assert.equal(sex,1);return text==='爸爸'?['爸爸']:['妈妈'];});
  assert.deepEqual(result.map(r=>r.status),['self','resolved','resolved','disconnected']);
  assert.deepEqual(result[1].path,['爸爸']);
});
test('reject invalid IDs, missing endpoints, duplicates and parent cycles',()=>{
  assert.throws(()=>parseFamily({...raw,people:[...raw.people,raw.people[0]]}));
  assert.throws(()=>parseFamily({...raw,links:[...raw.links,{from:'missing',to:'me',kind:'parent'}]}));
  assert.throws(()=>parseFamily({...raw,links:[...raw.links,{from:'mom',to:'dad',kind:'spouse'}]}));
  assert.throws(()=>parseFamily({...raw,links:[{from:'dad',to:'me',kind:'parent'},{from:'me',to:'mom',kind:'parent'},{from:'mom',to:'dad',kind:'parent'}]}));
  assert.throws(()=>parseFamily({...raw,focus:'<bad>'}));
});
test('unknown sex and multiple titles remain uncertain; local title is separate',()=>{
  const family=parseFamily({...raw,people:raw.people.map(p=>p.id==='dad'?{...p,localTitle:'家族自称'}:p.id==='mom'?{...p,sex:'unknown'}:p)});
  const result=derive(family,()=>['候选一','候选二']);
  assert.equal(result[1].status,'uncertain');
  assert.equal(result[1].person.localTitle,'家族自称');
  assert.deepEqual(result[2].titles,[]);
});
test('equal-length paths retain alternatives and graph labels are escaped',()=>{
  const family=parseFamily({focus:'me',people:[...raw.people,{id:'grand',name:'"\\<script>',sex:'male'}],links:[...raw.links,{from:'grand',to:'dad',kind:'parent'},{from:'grand',to:'mom',kind:'parent'}]});
  const relation=derive(family,({text})=>[text]).find(r=>r.person.id==='grand')!;
  assert.deepEqual(new Set(relation.path),new Set(['爸爸的爸爸','妈妈的爸爸']));
  assert.equal(relation.status,'uncertain');
  const dot=familyDot(family);
  assert.match(dot,/dir=none/);
  assert.ok(dot.includes('label="\\"\\\\<script>"'));
});
test('SDK package escapes personal fields and uses only inline image',()=>{
  const family=parseFamily({...raw,people:raw.people.map(p=>p.id==='me'?{...p,name:'<script>alert(1)</script>'}:p)});
  const manifest=JSON.parse(readFileSync(new URL('../plugins/family-graph/manifest.json',import.meta.url),'utf8'));
  const png=Buffer.from([137,80,78,71,13,10,26,10]);
  const pkg=buildFamilyPackage(family,derive(family,()=>['候选']),png,manifest);
  const html=Buffer.from(pkg.files[0].content,'base64').toString();
  assert.equal(pkg.manifest.id,'family.graph');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('data:image/png;base64,'));
  assert.throws(()=>buildFamilyPackage(family,[],Buffer.from('bad'),manifest));
});
