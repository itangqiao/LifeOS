import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWorkerConfiguration,workerConnectionOptions,assertWorkerDatabaseIdentity} from '../src/supervisor/kernel-worker-config.ts';
const valid={schema:1,pluginRoot:'/tmp/lifeos-store',dependencyDirectory:'/tmp/lifeos-tools',socketDirectory:'/tmp/lifeos-pg',port:5432,databaseOid:'12345',systemIdentifier:'1234567890123456789'};
test('worker configuration fixes database and role to dedicated local queue',()=>{
 const c=parseWorkerConfiguration(valid);
 assert.deepEqual(workerConnectionOptions(c),{host:'/tmp/lifeos-pg',port:5432,database:'lifeos_queue',user:'lifeos_queue',ssl:false,connectionTimeoutMillis:5000,statement_timeout:10000,application_name:'lifeos-intelligence-worker'});
 for(const patch of [{host:'example.com'},{database:'postgres'},{password:'secret'},{port:0},{pluginRoot:'relative'},{socketDirectory:'/tmp/a/../b'},{dependencyDirectory:'/tmp/lifeos-store/tools'},{databaseOid:'4294967296'},{systemIdentifier:'0'}])assert.throws(()=>parseWorkerConfiguration({...valid,...patch}),/invalid worker configuration|independent/);
});
test('worker verifies live Unix connection, database identity and least privileged role',()=>{
 const c=parseWorkerConfiguration(valid),row={database:'lifeos_queue',role:'lifeos_queue',session:'lifeos_queue',oid:valid.databaseOid,cluster:valid.systemIdentifier,local:true,login:true,superuser:false,createdb:false,createrole:false,replication:false,bypassrls:false,member:false,ownsDatabase:false,canCreate:true};
 assert.doesNotThrow(()=>assertWorkerDatabaseIdentity([row],c));
 for(const patch of [{local:false},{superuser:true},{role:'postgres'},{session:'postgres'},{member:true},{ownsDatabase:true},{oid:'999'},{cluster:'999'},{canCreate:false}])assert.throws(()=>assertWorkerDatabaseIdentity([{...row,...patch}],c),/identity or role mismatch/);
});
