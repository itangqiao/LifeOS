import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {PersistentResourceAuthority} from '../src/supervisor/kernel-resource-grants.ts';
import {withCatalogWriteLock} from '../src/supervisor/catalog-write-lock.ts';
import {createHash} from 'node:crypto';
import {parseManifest} from '../packages/plugin-sdk/src/index.ts';
import {DatabaseArchiveBroker,initializeDatabaseArchive} from '../src/supervisor/database-archive.ts';
import type {ResourceAuthority,ResourceGrant,ResourcePrincipal} from '../src/supervisor/kernel-resource-access.ts';
import type {CatalogActivationRecord} from '../src/supervisor/catalog-activation.ts';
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

const archiveManifest={...manifest('1.0.0'),id:'ci.archive'};
let instance=randomUUID(),archiveRevision=instance+':'+randomUUID(),enabled=false;
const archiveCatalog=():CatalogActivationRecord[]=>[{manifest:archiveManifest,source:'managed',revision:archiveRevision,desiredEnabled:enabled,admission:'ready'}];
const archivePlan=planDatabaseNamespace(archiveCatalog(),archiveManifest.id,'records');
await sql(archivePlan.provisionSql);
const initial=Buffer.from('{"fixture":"retained"}');
await initializeDatabaseArchive(config,archiveCatalog(),archiveManifest.id,'records',initial);
await assert.rejects(initializeDatabaseArchive(config,archiveCatalog(),archiveManifest.id,'records',initial));
enabled=true;
const principal=():ResourcePrincipal=>({subjectId:'fixture-user',pluginId:archiveManifest.id,installationId:instance});
const currentGrant=():ResourceGrant=>({grantId:randomUUID(),subjectId:'fixture-user',pluginId:archiveManifest.id,installationId:instance,revision:archiveRevision,manifestHash:createHash('sha256').update(JSON.stringify(parseManifest(archiveManifest))).digest('hex'),identity:archivePlan.identity,operations:['read','compare-and-swap'],state:'approved',expiresAt:Date.now()+60000});
let grant=currentGrant();
// Deliberately isolated fixture: grant/instance are host-controlled test
// evidence. Production must implement authoritative exclusion independently.
const archiveAuthority:ResourceAuthority={withCurrent:async(_principal,_key,run)=>run({catalog:archiveCatalog(),installationId:instance,grant,runtimeReady:true,draining:false})};
const broker=new DatabaseArchiveBroker(config,archiveAuthority),first=await broker.read(principal(),'records');
assert.deepEqual(first.archive,initial);
await assert.rejects(broker.read(principal(),'other'),/owned/);
const candidate=Buffer.from('{"fixture":"changed"}');
const writes=await Promise.allSettled([broker.compareAndSwap(principal(),'records',first.version,candidate),broker.compareAndSwap(principal(),'records',first.version,candidate)]);
assert.equal(writes.filter(w=>w.status==='fulfilled'&&w.value.status==='updated').length,1);
for(const w of writes)if(w.status==='rejected')assert.match(String(w.reason),/busy/);else assert.ok(['updated','conflict'].includes(w.value.status));
assert.deepEqual(await broker.compareAndSwap(principal(),'records',first.version,initial),{status:'conflict'});
const current=await broker.read(principal(),'records');assert.deepEqual(current.archive,candidate);
grant={...grant,state:'revoked'};await assert.rejects(broker.compareAndSwap(principal(),'records',current.version,initial),/grant/);
grant=currentGrant();enabled=false;await assert.rejects(broker.read(principal(),'records'),/lifecycle/);enabled=true;
const previousPrincipal=principal();instance=randomUUID();archiveRevision=instance+':'+randomUUID();grant=currentGrant();
await assert.rejects(broker.read(previousPrincipal,'records'),/lifecycle/);
assert.deepEqual(await broker.compareAndSwap(principal(),'records',current.version,initial),{status:'conflict'});
const reinstalled=await broker.read(principal(),'records');assert.deepEqual(reinstalled.archive,candidate);
await assert.rejects(sql('SET SESSION AUTHORIZATION '+archivePlan.role+'; SELECT * FROM '+archivePlan.schema+'.lifeos_archive_v1'),/permission denied/);
// Inject transport failure after actual COMMIT, and a close failure after
// actual cleanup. Both cases must preserve their distinct outcome.
const cleanupEvents:unknown[]=[];
const faultConfig=(loseCommit:boolean):TrustedDatabase=>({...config,onCleanupFailure:e=>cleanupEvents.push(e),connect:async()=>{
 const client=await connect();
 return {query:async(text,values)=>{const result=await client.query(text,values);if(loseCommit&&text==='COMMIT')throw Error('fixture lost acknowledgement');return result;},
  close:async()=>{await client.close();throw Error('fixture close failure');}};
}});
const closeBroker=new DatabaseArchiveBroker(faultConfig(false),archiveAuthority);
const done=await closeBroker.compareAndSwap(principal(),'records',reinstalled.version,initial);
assert.equal(done.status,'updated');assert.deepEqual(cleanupEvents.splice(0),[{stage:'close',outcome:'committed'}]);
const beforeLoss=await broker.read(principal(),'records');
const lossBroker=new DatabaseArchiveBroker(faultConfig(true),archiveAuthority);
assert.deepEqual(await lossBroker.compareAndSwap(principal(),'records',beforeLoss.version,candidate),{status:'outcome-unknown'});
assert.deepEqual(cleanupEvents.splice(0),[{stage:'close',outcome:'unknown'}]);
assert.deepEqual((await broker.read(principal(),'records')).archive,candidate);
console.log('Actual PostgreSQL archive CAS, retained reinstall, denied access, acknowledged commit and unknown outcome verified');

const grantHome=await mkdtemp(join(tmpdir(),'lifeos-pg-grants-'));
try{
 const provider=async()=>({catalog:archiveCatalog(),installationId:instance,runtimeReady:true,draining:false});
 const persisted=new PersistentResourceAuthority(grantHome,provider);
 const g=await persisted.approve(principal(),'records',['read','compare-and-swap'],Date.now()+60000,archiveRevision,archivePlan.identity);
 const restarted=new PersistentResourceAuthority(grantHome,provider);
 const persistentBroker=new DatabaseArchiveBroker(config,restarted),before=await persistentBroker.read(principal(),'records');
 // Actual child process uses the same persisted authority and outer lock.
 const mod=new URL('../src/supervisor/kernel-resource-grants.ts',import.meta.url).href;
 const lockMod=new URL('../src/supervisor/catalog-write-lock.ts',import.meta.url).href;
 const worker=`import {PersistentResourceAuthority} from ${JSON.stringify(mod)};import {withCatalogWriteLock} from ${JSON.stringify(lockMod)};const [root,id,op]=process.argv.slice(1);try{if(op==='revoke'){await new PersistentResourceAuthority(root,async()=>{throw Error('unexpected evidence');}).revoke(id);}else await withCatalogWriteLock(root,async()=>{});console.log('ok');}catch(e){console.error(e.message);process.exitCode=1;}`;
 const invoke=(op:string)=>execFileSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',worker,grantHome,g.grantId,op],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','pipe']});
 let contested=false;
 const guarded:TrustedDatabase={...config,connect:async()=>{
  const client=await connect();return {close:()=>client.close(),query:async(text,values)=>{
   const result=await client.query(text,values);
   if(text.startsWith('UPDATE ')&&text.includes('lifeos_archive_v1')){
    // UPDATE happened, COMMIT has not been issued. Revoke and lifecycle
    // writer in a separate process both fail without altering the grant.
    assert.throws(()=>invoke('revoke'),/catalog write coordination/);
    assert.throws(()=>invoke('lifecycle'),/catalog write coordination/);
    contested=true;
   }
   return result;
  }};
 }};
 const committed=await new DatabaseArchiveBroker(guarded,restarted).compareAndSwap(principal(),'records',before.version,initial);
 assert.equal(committed.status,'updated');assert.equal(contested,true);
 assert.match(invoke('revoke'),/ok/);
 await assert.rejects(persistentBroker.read(principal(),'records'),/grant/);
 assert.equal((await persisted.list())[0].state,'revoked');
 assert.deepEqual((await sql('SELECT archive FROM '+archivePlan.schema+'.lifeos_archive_v1')).rows[0].archive,initial);
 // Ordinary lifecycle change may now proceed after the committed CAS.
 await withCatalogWriteLock(grantHome,async()=>{enabled=false;});
 console.log('Actual PostgreSQL CAS and cross-process persistent grant revocation/lifecycle lock verified');
}finally{await rm(grantHome,{recursive:true,force:true});}

await sql('GRANT SELECT(archive) ON '+archivePlan.schema+'.lifeos_archive_v1 TO '+archivePlan.role);
await assert.rejects(broker.read(principal(),'records'),/lifecycle|columnAcl/); // prior fixture disabled the current lifecycle
enabled=true;
await assert.rejects(broker.read(principal(),'records'),/columnAcl/);
await sql('REVOKE SELECT(archive) ON '+archivePlan.schema+'.lifeos_archive_v1 FROM '+archivePlan.role);
assert.deepEqual((await broker.read(principal(),'records')).archive,initial);
console.log('Broker rejects column-level ACL drift before archive access');
