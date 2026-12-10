import assert from 'node:assert/strict';
import {generateKeyPairSync,randomUUID,sign} from 'node:crypto';
import {migrationApprovalPayload,migrationApprovalBytes,migrateWithApproval,type MigrationApproval,type MigrationAuthority} from '../src/supervisor/database-migration-approval.ts';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import type {CatalogWriteRecord} from '../src/supervisor/catalog-write-plan.ts';
import {planDatabaseNamespace} from '../src/supervisor/database-namespace.ts';
import {withTrustedDatabase,type DatabaseSession,type TrustedDatabase} from '../src/supervisor/database-transaction.ts';
import {migrateDatabaseResource,type DatabaseMigration} from '../src/supervisor/database-migrations.ts';
if(process.env.GITHUB_ACTIONS!=='true')throw Error('isolated CI fixture only');
const port=Number(process.argv[2]),tools=process.env.LIFEOS_PG_TEST_TOOLS;
if(!Number.isInteger(port)||port<1024||port>65535||!tools)throw Error('fixture config required');
const require=createRequire(join(tools,'package.json'));
const {Client}=require('pg') as {Client:new(config:object)=>{connect():Promise<void>;query(sql:string,values?:unknown[]):Promise<{rows:Record<string,unknown>[]} | {rows:Record<string,unknown>[]}[]>;end():Promise<void>}};
async function connect():Promise<DatabaseSession>{
 const client=new Client({host:'127.0.0.1',port,user:'postgres',database:'lifeos_fixture',password:'isolated-ci-fixture',connectionTimeoutMillis:5000});
 await client.connect();
 return {query:async(sql,values)=>{const result=await client.query(sql,values);return Array.isArray(result)?result.at(-1)!:result;},close:()=>client.end()};
}
const seed=await connect();
let config:TrustedDatabase;
try{
 const observed=(await seed.query("SELECT (SELECT oid::text FROM pg_database WHERE datname=current_database()) AS oid,(pg_control_system()).system_identifier::text AS cluster")).rows[0];
 config={database:'lifeos_fixture',admin:'postgres',databaseOid:String(observed.oid),systemIdentifier:String(observed.cluster),connect};
 await seed.query('REVOKE ALL ON SCHEMA public FROM PUBLIC; REVOKE TEMPORARY ON DATABASE lifeos_fixture FROM PUBLIC;');
}finally{await seed.close();}
const manifest=(version:string):PluginManifest=>({apiVersion:1,id:'ci.migrate',name:'Migration fixture',version,kind:'service',dependencies:[],entrypoints:{service:'dist/run'},capabilities:['data.own'],resources:[{kind:'database',key:'records',retention:'business'}]});
const catalog=(version:string):CatalogWriteRecord[]=>[{manifest:manifest(version),source:'managed',revision:version,desiredEnabled:false}];
const p=planDatabaseNamespace(catalog('1.0.0'),'ci.migrate','records');
async function sql(text:string,values?:unknown[]){
 const client=await connect();try{return await client.query(text,values);}finally{await client.close();}
}
await sql(p.provisionSql);
const v1:DatabaseMigration={version:1,operations:[{kind:'create-table',table:'records',columns:[{name:'value',type:'text'}]}]};
const v2:DatabaseMigration={version:2,operations:[{kind:'add-column',table:'records',column:{name:'active',type:'boolean'}}]};
const migrate=(version:string,items:DatabaseMigration[],mode:'initialize'|'resume')=>migrateDatabaseResource(config,catalog(version),'ci.migrate','records',items,mode);
assert.equal((await migrate('1.0.0',[v1],'initialize')).applied,1);
await sql('INSERT INTO '+p.schema+".records(value) VALUES ('retained')");
await assert.rejects(migrate('1.0.0',[v1],'initialize'),/already exists/);
assert.equal((await migrate('1.0.0',[v1],'resume')).applied,0);
assert.equal((await migrate('2.0.0',[v1,v2],'resume')).applied,1);
await assert.rejects(migrate('1.0.0',[v1],'resume'),/downgrade/);
await assert.rejects(migrate('2.0.0',[{version:1,operations:[{kind:'create-table',table:'other',columns:[{name:'value',type:'text'}]}]},v2],'resume'),/history mismatch/);
const fail:DatabaseMigration={version:3,operations:[{kind:'add-column',table:'records',column:{name:'temporary',type:'text'}},{kind:'create-table',table:'records',columns:[{name:'x',type:'text'}]}]};
await assert.rejects(migrate('3.0.0',[v1,v2,fail],'resume'));
assert.equal((await sql('SELECT version FROM '+p.schema+'.lifeos_migrations ORDER BY version')).rows.length,2);
assert.equal((await sql("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema=$1 AND column_name='temporary'",[p.schema])).rows[0].n,0);
await assert.rejects(sql('SET SESSION AUTHORIZATION '+p.role+'; SELECT * FROM '+p.schema+'.lifeos_migrations'),/permission denied/);
await sql('GRANT SELECT ON '+p.schema+'.lifeos_migrations TO '+p.role);
await assert.rejects(migrate('2.0.0',[v1,v2],'resume'),/ledger ownership/);
await sql('REVOKE ALL ON '+p.schema+'.lifeos_migrations FROM '+p.role);
let ready!:()=>void,release!:()=>void;
const acquired=new Promise<void>(r=>{ready=r;}),hold=new Promise<void>(r=>{release=r;});
const owner=withTrustedDatabase(config,p.identity,async()=>{ready();await hold;});
try{await Promise.race([acquired,owner.then(()=>{throw Error('lock released early');})]);await assert.rejects(migrate('2.0.0',[v1,v2],'resume'),/busy/);}
finally{release();await owner;}
await assert.rejects(withTrustedDatabase({...config,databaseOid:'1'},p.identity,async()=>assert.fail()),/identity mismatch/);
assert.equal((await migrate('2.0.0',[v1,v2],'resume')).applied,0);
assert.deepEqual((await sql('SELECT value,active FROM '+p.schema+'.records')).rows,[{value:'retained',active:null}]);
console.log('Actual PostgreSQL pinned session, advisory transaction lock, additive migration, rollback, ledger denial and retained reattach verified');

const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const signedRecords=catalog('2.0.0'),signedPayload=migrationApprovalPayload(config,signedRecords,'ci.migrate','records',[v1,v2],'resume');
let signedApproval:MigrationApproval={approvalId:randomUUID(),expiresAt:Date.now()+60000,state:'approved',signature:''};
signedApproval.signature=sign(null,migrationApprovalBytes(signedPayload,signedApproval),privateKey).toString('base64');
const authority:MigrationAuthority={withCurrent:async run=>run({records:signedRecords,approval:signedApproval,operatorKey:publicKey,stopped:true})};
assert.equal((await migrateWithApproval(config,authority,'ci.migrate','records',[v1,v2],'resume')).applied,0);
await assert.rejects(migrateWithApproval(config,authority,'ci.migrate','records',[v1,v2,fail],'resume'),/does not match/);
signedApproval={...signedApproval,state:'revoked'};
await assert.rejects(migrateWithApproval(config,authority,'ci.migrate','records',[v1,v2],'resume'),/active migration approval/);
assert.deepEqual((await sql('SELECT value,active FROM '+p.schema+'.records')).rows,[{value:'retained',active:null}]);
console.log('Signed migration plan verified against actual retained PostgreSQL resource; tampered and revoked approvals refused');
