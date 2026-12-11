import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import type {CatalogWriteRecord} from '../src/supervisor/catalog-write-plan.ts';
import {planDatabaseNamespace,planDatabaseNamespaceAudit,assertDatabaseNamespaceAudit} from '../src/supervisor/database-namespace.ts';
const manifest=(id:string,version='1.0.0'):PluginManifest=>({apiVersion:1,id,name:id,version,kind:'service',dependencies:[],entrypoints:{service:'dist/run'},capabilities:['data.own'],resources:[{kind:'database',key:'records',retention:'business'},{kind:'database',key:'archive',retention:'business'}]});
const record=(m:PluginManifest,revision='r1'):CatalogWriteRecord=>({manifest:m,source:'managed',revision,desiredEnabled:false});
test('database namespace is stable per resource identity and isolated across owners and resource keys',()=>{
 const a=record(manifest('demo.a')),b=record(manifest('demo.b')),records=[a,b];
 const first=planDatabaseNamespace(records,'demo.a','records'),second=planDatabaseNamespace(records,'demo.b','records'),archive=planDatabaseNamespace(records,'demo.a','archive');
 assert.equal(first.identity,'demo.a:database:records');assert.equal(first.retention,'business');
 assert.equal(new Set([first.schema,second.schema,archive.schema]).size,3);
 assert.equal(new Set([first.role,second.role,archive.role]).size,3);
 assert.match(first.schema,/^lifeos_d_[a-f0-9]{48}$/);assert.match(first.role,/^lifeos_r_[a-f0-9]{48}$/);
 const upgraded=planDatabaseNamespace([record(manifest('demo.a','2.0.0'),'r2'),b],'demo.a','records');
 assert.equal(upgraded.schema,first.schema);assert.equal(upgraded.role,first.role);assert.equal(upgraded.ownerMarker,first.ownerMarker);
 assert.notEqual(upgraded.manifestHash,first.manifestHash);assert.notEqual(upgraded.revision,first.revision);
 assert.match(first.provisionSql,/NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS/);
 assert.match(first.provisionSql,/REVOKE ALL ON SCHEMA/);assert.doesNotMatch(first.provisionSql,/DROP |IF NOT EXISTS|GRANT CREATE/);
});
test('database namespace plan rejects undeclared, foreign, invalid or unauthorized declarations',()=>{
 const m=manifest('demo.a'),a=record(m);
 assert.throws(()=>planDatabaseNamespace([a],'demo.b','records'),/owner not installed/);
 assert.throws(()=>planDatabaseNamespace([a],'demo.a','../../other'),/resource not declared/);
 assert.throws(()=>planDatabaseNamespace([record({...m,capabilities:[]})],'demo.a','records'),/data.own/);
 assert.throws(()=>planDatabaseNamespace([record({...m,resources:[{kind:'database',key:'records',retention:'runtime'}]})],'demo.a','records'),/database must require/);
 assert.throws(()=>planDatabaseNamespace([a,a],'demo.a','records'),/duplicate/);
});

test('namespace audit validates trusted connection names and complete exact boolean evidence',()=>{
 const records=[record(manifest('demo.a'))];
 const a=planDatabaseNamespaceAudit(records,'demo.a','records',{database:'lifeos_fixture',admin:'postgres'});
 assert.match(a.checksSql,/pg_auth_members/);assert.match(a.checksSql,/aclexplode/);
 assert.throws(()=>planDatabaseNamespaceAudit(records,'demo.a','records',{database:"x'; DROP SCHEMA public;",admin:'postgres'}),/invalid PostgreSQL/);
 assert.throws(()=>assertDatabaseNamespaceAudit({connection:true}),/invalid database namespace audit/);
 const evidence=Object.fromEntries(['connection','schemaOwner','roleOwner','roleFlags','memberships','databasePrivileges','schemaPrivileges','schemaAcl','foreignSchemas','relationOwnership','relationAcl','noRoutines','columnAcl','defaultAcl','relationBehavior','foreignRelationAcl'].map(k=>[k,true]));
 assert.deepEqual(assertDatabaseNamespaceAudit(evidence),{verified:true});
 assert.throws(()=>assertDatabaseNamespaceAudit({...evidence,schemaOwner:false}),/schemaOwner/);
});
