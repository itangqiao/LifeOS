import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withTrustedDatabase,databaseResourceLock,DatabaseCommitUncertainError,type DatabaseCleanupEvent,type DatabaseSession,type TrustedDatabase} from '../src/supervisor/database-transaction.ts';
import {compileDatabaseMigrations,type DatabaseMigration} from '../src/supervisor/database-migrations.ts';
const migrations:DatabaseMigration[]=[{version:1,operations:[{kind:'create-table',table:'records',columns:[{name:'value',type:'text'}]}]},{version:2,operations:[{kind:'add-column',table:'records',column:{name:'active',type:'boolean'}}]}];
test('additive migration compiler rejects arbitrary identifiers, gaps and reserved ledger; digest deterministic',()=>{
 const a=compileDatabaseMigrations('lifeos_d_alpha',migrations);
 assert.equal(a.length,2);assert.deepEqual(a,compileDatabaseMigrations('lifeos_d_alpha',migrations));
 assert.match(a[0].statements[0],/^CREATE TABLE "lifeos_d_alpha"\."records"/);
 assert.notEqual(a[0].digest,a[1].digest);
 assert.throws(()=>compileDatabaseMigrations('lifeos_d_alpha',[migrations[1]]),/contiguous/);
 assert.throws(()=>compileDatabaseMigrations('lifeos_d_alpha',[{version:1,operations:[{kind:'create-table',table:'lifeos_migrations',columns:[{name:'x',type:'text'}]}]}]),/identifier/);
 assert.throws(()=>compileDatabaseMigrations('lifeos_d_alpha',[{version:1,operations:[{kind:'add-column',table:'x; DROP TABLE y',column:{name:'x',type:'text'}}]}]),/identifier/);
});
test('trusted transaction pins connection, checks cluster identity, rejects contention, rolls back and closes',async()=>{
 const calls:string[]=[];let closed=0,locked=true,cluster='222';
 const session:DatabaseSession={query:async sql=>{
  calls.push(sql);
  return {rows:sql.includes('pg_control_system')?[{database:'fixture',admin:'postgres',session:'postgres',oid:'111',cluster}]:sql.includes('pg_try_advisory')?[{locked}]:[]};
 },close:async()=>{closed++;}};
 const config:TrustedDatabase={database:'fixture',admin:'postgres',databaseOid:'111',systemIdentifier:'222',connect:async()=>session};
 assert.equal(await withTrustedDatabase(config,'demo.a:database:records',async()=>42),42);
 assert.equal(calls.at(-1),'COMMIT');assert.equal(closed,1);
 locked=false;await assert.rejects(withTrustedDatabase(config,'demo.a:database:records',async()=>assert.fail()),/busy/);
 assert.equal(calls.at(-1),'ROLLBACK');assert.equal(closed,2);
 cluster='333';await assert.rejects(withTrustedDatabase(config,'demo.a:database:records',async()=>assert.fail()),/identity mismatch/);
 assert.equal(calls.at(-1),'ROLLBACK');assert.equal(closed,3);
 assert.notEqual(databaseResourceLock('a'),databaseResourceLock('b'));
});

test('cleanup errors preserve acknowledged commit, original failure and unknown commit independently',async()=>{
 const primary=Error('primary'),lost=Error('lost commit acknowledgement'),events:DatabaseCleanupEvent[]=[];
 let failCommit=false,failRollback=false;
 const config:TrustedDatabase={database:'fixture',admin:'postgres',databaseOid:'111',systemIdentifier:'222',
  onCleanupFailure:e=>{events.push(e);throw Error('diagnostic failure');},
  connect:async()=>({
   query:async sql=>{
    if(sql==='COMMIT'&&failCommit)throw lost;
    if(sql==='ROLLBACK'&&failRollback)throw Error('rollback transport failure');
    return {rows:sql.includes('pg_control_system')?[{database:'fixture',admin:'postgres',session:'postgres',oid:'111',cluster:'222'}]:sql.includes('pg_try_advisory')?[{locked:true}]:[]};
   },close:async()=>{throw Error('private connection cleanup error');}
  })};
 assert.equal(await withTrustedDatabase(config,'demo.a:database:records',async()=>42),42);
 assert.deepEqual(events.splice(0),[{stage:'close',outcome:'committed'}]);
 failRollback=true;
 await assert.rejects(withTrustedDatabase(config,'demo.a:database:records',async()=>{throw primary;}),e=>e===primary);
 assert.deepEqual(events.splice(0),[{stage:'rollback',outcome:'not-committed'},{stage:'close',outcome:'not-committed'}]);
 failCommit=true;
 await assert.rejects(withTrustedDatabase(config,'demo.a:database:records',async()=>42),e=>e instanceof DatabaseCommitUncertainError&&e.cause===lost);
 assert.deepEqual(events.splice(0),[{stage:'rollback',outcome:'unknown'},{stage:'close',outcome:'unknown'}]);
});
