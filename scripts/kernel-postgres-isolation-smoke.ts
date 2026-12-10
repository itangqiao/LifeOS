import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import type {CatalogWriteRecord} from '../src/supervisor/catalog-write-plan.ts';
import {planDatabaseNamespace,planDatabaseNamespaceAudit,assertDatabaseNamespaceAudit} from '../src/supervisor/database-namespace.ts';
if(process.env.GITHUB_ACTIONS!=='true')throw Error('isolated CI fixture only');
const container=process.argv[2];
if(!container||!/^lifeos-pg-ci-[0-9]+-[0-9]+$/.test(container))throw Error('isolated fixture container required');
const manifest=(id:string):PluginManifest=>({apiVersion:1,id,name:id,version:'1.0.0',kind:'service',dependencies:[],entrypoints:{service:'dist/run'},capabilities:['data.own'],resources:[{kind:'database',key:'records',retention:'business'}]});
const records:CatalogWriteRecord[]=['ci.alpha','ci.beta'].map(id=>({manifest:manifest(id),source:'managed',revision:'fixture',desiredEnabled:false}));
const a=planDatabaseNamespace(records,'ci.alpha','records'),b=planDatabaseNamespace(records,'ci.beta','records');
function sql(input:string){
 return execFileSync('docker',['exec','-i',container,'psql','-X','-U','postgres','-d','lifeos_fixture','-At','-v','ON_ERROR_STOP=1'],{input:'\\set VERBOSITY verbose\n'+input,encoding:'utf8',timeout:15000,stdio:['pipe','pipe','pipe']}).trim();
}
function denied(input:string,code:string){
 let error:unknown;
 try{sql(input);}catch(e){error=e;}
 assert.ok(error,'expected PostgreSQL refusal');
 const stderr=String((error as {stderr?:unknown}).stderr??'');
 assert.match(stderr,new RegExp('\\b'+code+'\\b'));
}
// Harden only this isolated database. Production baseline is a separate
// operator-managed prerequisite; no changes to existing databases.
sql('REVOKE ALL ON SCHEMA public FROM PUBLIC; REVOKE TEMPORARY ON DATABASE lifeos_fixture FROM PUBLIC;');
sql(a.provisionSql);sql(b.provisionSql);
sql('CREATE TABLE '+a.schema+'.records (id integer PRIMARY KEY, value text); CREATE TABLE '+b.schema+'.records (id integer PRIMARY KEY, value text);');
sql("INSERT INTO "+b.schema+".records VALUES (1,'beta-private');");
assert.match(sql('SET SESSION AUTHORIZATION '+a.role+"; INSERT INTO "+a.schema+".records VALUES (1,'alpha'); SELECT value FROM "+a.schema+".records WHERE id=1;"),/alpha$/);
denied('SET SESSION AUTHORIZATION '+a.role+'; SELECT * FROM '+b.schema+'.records;', '42501');
denied('SET SESSION AUTHORIZATION '+b.role+'; SELECT * FROM '+a.schema+'.records;', '42501');
denied('SET SESSION AUTHORIZATION '+a.role+'; CREATE TABLE '+a.schema+'.unapproved(id integer);','42501');
denied('SET SESSION AUTHORIZATION '+a.role+'; CREATE TABLE public.unapproved(id integer);','42501');
denied('SET SESSION AUTHORIZATION '+a.role+'; SET ROLE '+b.role+';','42501');
denied('SET SESSION AUTHORIZATION '+a.role+'; DROP SCHEMA '+a.schema+' CASCADE;','42501');
denied(a.provisionSql,'42710');
assert.match(sql('SELECT obj_description(oid,\'pg_namespace\') FROM pg_namespace WHERE nspname=\''+a.schema+'\';'),new RegExp(a.ownerMarker+'$'));
assert.match(sql("SELECT rolcanlogin,rolsuper,rolcreaterole,rolcreatedb,rolbypassrls FROM pg_roles WHERE rolname='"+a.role+"';"),/f\|f\|f\|f\|f$/);
assert.match(sql('SELECT value FROM '+a.schema+'.records;'),/alpha$/);
console.log('PostgreSQL actual namespace isolation, owner marker, no-login role and retained collision verified');

const audit=planDatabaseNamespaceAudit(records,'ci.alpha','records',{database:'lifeos_fixture',admin:'postgres'});
const observe=()=>JSON.parse(sql(audit.checksSql));
assertDatabaseNamespaceAudit(observe());
sql("COMMENT ON SCHEMA "+a.schema+" IS 'foreign';");
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/schemaOwner/);
sql("COMMENT ON SCHEMA "+a.schema+" IS '"+a.ownerMarker+"';");
sql('GRANT CREATE ON SCHEMA '+a.schema+' TO '+a.role+';');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/schemaPrivileges/);
sql('REVOKE CREATE ON SCHEMA '+a.schema+' FROM '+a.role+';');
sql('GRANT SELECT ON '+a.schema+'.records TO PUBLIC;');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/relationAcl/);
sql('REVOKE SELECT ON '+a.schema+'.records FROM PUBLIC;');
sql('GRANT '+b.role+' TO '+a.role+';');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/memberships/);
sql('REVOKE '+b.role+' FROM '+a.role+';');
sql('GRANT USAGE ON SCHEMA '+b.schema+' TO '+a.role+';');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/foreignSchemas/);
sql('REVOKE USAGE ON SCHEMA '+b.schema+' FROM '+a.role+';');
assertDatabaseNamespaceAudit(observe());
assert.match(sql('SELECT value FROM '+a.schema+'.records;'),/alpha$/);
console.log('PostgreSQL ownership and privilege drift audit verified; retained row intact');

sql('GRANT SELECT(value) ON '+a.schema+'.records TO PUBLIC;');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/columnAcl/);
sql('REVOKE SELECT(value) ON '+a.schema+'.records FROM PUBLIC;');
sql('ALTER DEFAULT PRIVILEGES IN SCHEMA '+a.schema+' GRANT SELECT ON TABLES TO PUBLIC;');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/defaultAcl/);
sql('ALTER DEFAULT PRIVILEGES IN SCHEMA '+a.schema+' REVOKE SELECT ON TABLES FROM PUBLIC;');
sql('GRANT SELECT ON '+b.schema+'.records TO '+a.role+';');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/foreignRelationAcl/);
sql('REVOKE SELECT ON '+b.schema+'.records FROM '+a.role+';');
sql('GRANT SELECT(value) ON '+b.schema+'.records TO '+a.role+';');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/foreignRelationAcl/);
sql('REVOKE SELECT(value) ON '+b.schema+'.records FROM '+a.role+';');
sql('ALTER TABLE '+a.schema+'.records ENABLE ROW LEVEL SECURITY;');
assert.throws(()=>assertDatabaseNamespaceAudit(observe()),/relationBehavior/);
sql('ALTER TABLE '+a.schema+'.records DISABLE ROW LEVEL SECURITY;');
assertDatabaseNamespaceAudit(observe());
assert.match(sql('SELECT value FROM '+a.schema+'.records;'),/alpha$/);
console.log('Column ACL, default ACL, foreign relation and RLS drift refused; original data retained');
