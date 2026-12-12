import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {encodeFamily} from '../plugins/family-graph/src/archive.ts';
import {createPostgresArchivePlan,readArchiveRows,inspectArchiveUpdateRows,FAMILY_ARCHIVE_LIMIT} from '../plugins/family-graph/src/postgres-archive-plan.ts';
const schema='lifeos_d_'+'a'.repeat(48);
const fixture=encodeFamily(parseFamily({focus:'ego',people:[{id:'ego',name:"虚构成员 ' 测试",sex:'unknown'}],links:[]}));
test('statement plans target only syntactically valid dedicated namespace and fixed singleton row',()=>{
 const p=createPostgresArchivePlan(schema);
 assert.match(p.createTableSql,/CREATE TABLE "lifeos_d_[a-f0-9]{48}"\."family_archive_v1"/);
 assert.match(p.createTableSql,/slot = 1/);
 assert.match(p.createTableSql,/archive bytea NOT NULL/);
 assert.doesNotMatch(p.createTableSql,/IF NOT EXISTS|DROP|TRUNCATE/);
 assert.match(p.readSql,/WHERE slot = 1$/);
 for(const value of ['public','lifeos_d_'+'a'.repeat(47),'lifeos_d_'+'A'.repeat(48),schema+'"; DROP TABLE x; --'])assert.throws(()=>createPostgresArchivePlan(value));
});
test('initialization and CAS carry canonical bytes and opaque revisions as parameters',()=>{
 const p=createPostgresArchivePlan(schema),before="fixture:'before",after='fixture:after';
 const input=Buffer.from(fixture),i=p.initialize(before,input),u=p.update(before,after,input);
 assert.match(i.text,/VALUES \(1, \$1, \$2\) RETURNING revision$/);
 assert.match(u.text,/SET revision = \$2, archive = \$3 WHERE slot = 1 AND revision = \$1 RETURNING revision$/);
 assert.ok(!i.text.includes(before)&&!u.text.includes(before)&&!u.text.includes(after));
 assert.doesNotMatch(i.text,/ON CONFLICT/);
 assert.deepEqual(i.values,[before,fixture]);assert.deepEqual(u.values,[before,after,fixture]);
 input.fill(0);assert.deepEqual(i.values[1],fixture);assert.deepEqual(u.values[2],fixture);
 assert.throws(()=>p.update(before,before,fixture));
});
test('planning rejects noncanonical, oversized and invalid-version inputs before execution',()=>{
 const p=createPostgresArchivePlan(schema);
 const old=Buffer.from(JSON.stringify({focus:'ego',people:[{id:'ego',name:'旧档案',sex:'unknown'}],links:[]}));
 const bad=Buffer.from(fixture);bad[0]=0xff;
 for(const value of [old,bad,Buffer.alloc(FAMILY_ARCHIVE_LIMIT+1),Buffer.alloc(0)])assert.throws(()=>p.initialize('v1',value));
 for(const version of ['', 'x'.repeat(257), 'bad\nversion', '\ud800'])assert.throws(()=>p.initialize(version,fixture));
});
test('row decoder preserves exact canonical bytes and never initializes missing archives',()=>{
 const archive=Buffer.from(fixture),result=readArchiveRows([{revision:'v1',archive}]);
 assert.deepEqual(result,{version:'v1',archive:fixture});archive.fill(0);assert.deepEqual(result.archive,fixture);
 for(const rows of [[],[{revision:'v1',archive:fixture},{revision:'v2',archive:fixture}],[{revision:'v1',archive:'text'}],[{revision:'v1',archive:Buffer.from('{}')}],null])assert.throws(()=>readArchiveRows(rows));
});
test('CAS statement result distinguishes zero matching rows from malformed outcomes',()=>{
 assert.equal(inspectArchiveUpdateRows([],'v2'),'no-match');
 assert.equal(inspectArchiveUpdateRows([{revision:'v2'}],'v2'),'matched');
 for(const rows of [null,[{revision:'v1'}],[{revision:'v2'},{revision:'v2'}],[null]])assert.throws(()=>inspectArchiveUpdateRows(rows,'v2'));
});
