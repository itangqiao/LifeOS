import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALECT, SOURCES, dialectCandidates, searchDialect, compareDialect, compareRelationDialect } from '../plugins/family-graph/src/dialect.ts';
import type { Relation } from '../plugins/family-graph/src/model.ts';
const r=(path:string[],status:Relation['status']='resolved'):Relation=>({person:{id:'x',name:'示例',sex:'male',localTitle:'自定义'},path,titles:['标准称谓'],status});
test('dialect candidates preserve region, source and reference usage',()=>{
  const father=dialectCandidates(r(['爸爸']));
  assert.equal(father.length,7);
  assert.ok(father.every(x=>SOURCES[x.region].url.startsWith('https://')));
  assert.deepEqual(dialectCandidates(r(['妈妈的爸爸']),'hejiang').map(x=>x.term),['家公','家家','外公']);
  assert.deepEqual(dialectCandidates(r(['妈妈的爸爸']),'luzhou').map(x=>x.term),['外公']);
});
test('dialect matching does not overwrite family terms or resolve ambiguous routes',()=>{
  const relation=r(['爸爸的妈妈']);
  assert.equal(dialectCandidates(relation)[0].term,'婆');
  assert.equal(relation.person.localTitle,'自定义');
  assert.deepEqual(dialectCandidates(r(['爸爸的妈妈','妈妈的妈妈'])),[]);
  assert.deepEqual(dialectCandidates(r(['爸爸'],'uncertain')),[]);
  assert.deepEqual(dialectCandidates(r(['父母'])),[]);
});
test('seed entries have unique region-path-term keys',()=>{
  assert.equal(new Set(DIALECT.map(x=>[x.region,x.path,x.term].join('|'))).size,DIALECT.length);
  assert.equal(DIALECT.length,180);
});

test('historical entries remain reference-only; modern regional in-laws are matched exactly',()=>{
  assert.ok(DIALECT.some(e=>e.term==='天天'&&e.usage==='historical'));
  assert.ok(dialectCandidates(r(['妈妈的爸爸'])).every(e=>e.usage!=='historical'));
  assert.deepEqual(dialectCandidates(r(['老公的爸爸']),'hejiang').map(e=>e.term),['老人公']);
});

test('dictionary search separates historical sources and preserves reference usage',()=>{
 const modern=searchDialect('老丈人');
 assert.equal(modern.length,2);assert.ok(modern.every(x=>x.usage==='reference'&&x.source.url.startsWith('https://')));
 assert.equal(searchDialect('天天').length,0);
 assert.equal(searchDialect('天天','historical').length,1);
 assert.equal(searchDialect('家家','all').length,3);
 assert.equal(searchDialect('','modern','hejiang-history').length,0);
 assert.throws(()=>searchDialect('x'.repeat(121)));
});


test('Yongchuan historical survey entries stay region-scoped and do not become modern recommendations',()=>{
 const rows=searchDialect('','historical','yongchuan');
 assert.equal(rows.length,11);
 assert.ok(rows.every(e=>e.usage==='historical'&&e.source.region.includes('永川')&&e.source.url===SOURCES.yongchuan.url));
 assert.deepEqual(searchDialect('家爷','all','yongchuan').map(e=>e.path),['老公的爸爸']);
 assert.deepEqual(searchDialect('家娘','all','yongchuan').map(e=>e.path),['老公的妈妈']);
 assert.equal(searchDialect('重庆永川','all').length,11);
 assert.equal(searchDialect('','modern','yongchuan').length,0);
 assert.deepEqual(dialectCandidates(r(['爸爸']),'yongchuan'),[]);
 assert.deepEqual(dialectCandidates(r(['老公的爸爸']),'yongchuan'),[]);
});


test('regional comparison aligns paths and retains both sides when searching a single term',()=>{
 const rows=compareDialect('老汉儿','luzhou','yongchuan');
 assert.equal(rows.length,1);assert.equal(rows[0].path,'爸爸');
 assert.deepEqual(rows[0].left.map(e=>e.term),['老汉儿','爸爸']);
 assert.deepEqual(rows[0].right.map(e=>e.term),['爹']);
 assert.equal(rows[0].right[0].usage,'historical');
 assert.equal(rows[0].right[0].source.url,SOURCES.yongchuan.url);
 const missing=compareDialect('外公','luzhou','yongchuan');assert.equal(missing.length,1);assert.deepEqual(missing[0].right,[]);
 const reverse=compareDialect('老汉儿','yongchuan','luzhou');assert.deepEqual(reverse[0].left,rows[0].right);
});
test('regional comparison respects era scope and rejects identical or invalid selections',()=>{
 assert.ok(compareDialect('','luzhou','yongchuan','modern').every(row=>row.right.length===0));
 assert.ok(compareDialect('','luzhou','yongchuan','historical').every(row=>row.left.length===0));
 assert.deepEqual(compareDialect('无匹配词条','luzhou','yongchuan'),[]);
 assert.throws(()=>compareDialect('','luzhou','luzhou'));
 assert.throws(()=>compareDialect('x'.repeat(121),'luzhou','yongchuan'));
});


test('pair comparison uses only the exact resolved path, keeps historical evidence separate and leaves custom titles unchanged',()=>{
 const rel=r(['爸爸']),both=compareRelationDialect(rel,'luzhou','yongchuan');
 assert.equal(both.status,'resolved');assert.deepEqual(both.left.map(e=>e.term),['老汉儿','爸爸']);assert.deepEqual(both.right.map(e=>e.term),['爹']);assert.equal(both.right[0].usage,'historical');
 assert.equal(rel.person.localTitle,'自定义');assert.deepEqual(compareRelationDialect(rel,'luzhou','yongchuan','modern').right,[]);
 assert.deepEqual(compareRelationDialect(r(['爸爸','妈妈']),'luzhou','yongchuan'),{status:'uncertain',left:[],right:[]});
 assert.deepEqual(compareRelationDialect(r(['爸爸'],'uncertain'),'luzhou','yongchuan'),{status:'uncertain',left:[],right:[]});
 assert.deepEqual(compareRelationDialect(r(['爸爸的爸爸的妈妈']),'luzhou','yongchuan').left,[]);
 assert.throws(()=>compareRelationDialect(rel,'luzhou','luzhou'));
});

test('Luzhou expanded paths preserve documented variants and unresolved routes',()=>{
 assert.ok(dialectCandidates(r(['爸爸的弟弟']),'luzhou').some(e=>e.term==='排行＋嗒'));
 assert.ok(dialectCandidates(r(['妈妈的哥哥的儿子']),'luzhou').some(e=>e.term==='老表'));
 assert.ok(dialectCandidates(r(['老婆的妈妈']),'luzhou').some(e=>e.term==='丈母娘'&&e.usage==='reference'));
 assert.deepEqual(dialectCandidates(r(['爸爸的弟弟'],'uncertain'),'luzhou'),[]);
 assert.equal(searchDialect('','modern','luzhou').length,94);
});
