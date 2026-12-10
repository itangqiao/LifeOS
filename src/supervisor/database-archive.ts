import {randomUUID} from 'node:crypto';
import {planDatabaseNamespace,planDatabaseNamespaceAudit,assertDatabaseNamespaceAudit} from './database-namespace.ts';
import {withTrustedDatabase,DatabaseCommitUncertainError,type DatabaseSession,type TrustedDatabase} from './database-transaction.ts';
import {authorizeResourceAccess,type ResourceAuthority,type ResourcePrincipal,type ResourceOperation} from './kernel-resource-access.ts';
import type {CatalogWriteRecord} from './catalog-write-plan.ts';

export const DATABASE_ARCHIVE_LIMIT=128*1024;
const tableName='lifeos_archive_v1',marker='lifeos:kernel:archive:v1';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const tokenPattern=/^[a-f0-9-]{36}:[a-f0-9-]{36}$/;
function checkedBytes(raw:unknown){
 if(!Buffer.isBuffer(raw)||raw.length<1||raw.length>DATABASE_ARCHIVE_LIMIT)throw Error('invalid archive bytes');
 return Buffer.from(raw);
}
function table(schema:string){
 if(!/^lifeos_d_[a-f0-9]{48}$/.test(schema))throw Error('invalid archive namespace');
 return '"'+schema+'"."'+tableName+'"';
}
async function audit(session:DatabaseSession,sql:string){
 const q=await session.query(sql);
 if(q.rows.length!==1)throw Error('invalid database audit result');
 assertDatabaseNamespaceAudit(Object.values(q.rows[0])[0]);
}
async function assertArchiveTable(session:DatabaseSession,schema:string,admin:string){
 const q=await session.query(
  "SELECT c.relkind='r' AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname=$2) AND obj_description(c.oid,'pg_class')=$3 AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity AND NOT EXISTS(SELECT 1 FROM aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee<>c.relowner) AND NOT EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal) AND (SELECT count(*) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped)=3 AND (SELECT count(*) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attnotnull AND ((a.attname='slot' AND a.atttypid='smallint'::regtype) OR (a.attname='revision' AND a.atttypid='uuid'::regtype) OR (a.attname='archive' AND a.atttypid='bytea'::regtype)))=3 AS valid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname='lifeos_archive_v1'",
  [schema,admin,marker]);
 if(q.rows.length!==1||q.rows[0].valid!==true)throw Error('archive table ownership or ACL mismatch');
}
function readRow(rows:Record<string,unknown>[]){
 if(rows.length!==1||rows[0].slot!==1||typeof rows[0].revision!=='string'||!uuid.test(rows[0].revision))throw Error('archive row missing or invalid');
 return {revision:rows[0].revision,archive:checkedBytes(rows[0].archive)};
}
/** Internal trusted migration step, CREATE-only; never auto-initialize on
 * read or adopt an existing table. Caller must hold stopped lifecycle and
 * explicit migration authority. No production route invokes this function. */
export async function initializeDatabaseArchive(config:TrustedDatabase,records:readonly CatalogWriteRecord[],pluginId:string,key:string,initial:Buffer){
 const bytes=checkedBytes(initial),p=planDatabaseNamespace(records,pluginId,key);
 if(records.find(r=>r.manifest.id===pluginId)?.desiredEnabled!==false)throw Error('disable plugin before archive initialization');
 const checks=planDatabaseNamespaceAudit(records,pluginId,key,config),T=table(p.schema);
 return withTrustedDatabase(config,p.identity,async session=>{
  await audit(session,checks.checksSql);
  await session.query('CREATE TABLE '+T+' (slot smallint PRIMARY KEY CHECK(slot=1), revision uuid NOT NULL, archive bytea NOT NULL CHECK(octet_length(archive) BETWEEN 1 AND '+DATABASE_ARCHIVE_LIMIT+'))');
  await session.query('REVOKE ALL ON TABLE '+T+' FROM PUBLIC, "'+p.role+'"');
  await session.query("COMMENT ON TABLE "+T+" IS '"+marker+"'");
  await session.query('INSERT INTO '+T+' (slot,revision,archive) VALUES (1,$1,$2)',[randomUUID(),bytes]);
  await assertArchiveTable(session,p.schema,config.admin);
  return {identity:p.identity,retention:'business' as const};
 });
}
export type ArchiveSnapshot={version:string;archive:Buffer};
export type ArchiveWriteResult={status:'updated';version:string}|{status:'conflict'}|{status:'outcome-unknown'};
/** Fixed host handler with no plugin-supplied SQL/table/schema. Authority
 * MUST hold real lifecycle and grant exclusion through database COMMIT.
 * Existing adapter is an internal contract; do not expose it to HTTP or
 * claim production authorization while authority remains unimplemented. */
export class DatabaseArchiveBroker{
 private config:TrustedDatabase;
 private authority:ResourceAuthority;
 constructor(config:TrustedDatabase,authority:ResourceAuthority){this.config=config;this.authority=authority;}
 private async transaction<T>(principal:ResourcePrincipal,key:string,operation:ResourceOperation,fn:(session:DatabaseSession,tableName:string,instance:string)=>Promise<T>){
  const subject=Object.freeze({...principal});
  return this.authority.withCurrent(subject,key,async evidence=>{
   const access=authorizeResourceAccess(subject,key,operation,evidence);
   const p=planDatabaseNamespace(evidence.catalog,subject.pluginId,key);
   const checks=planDatabaseNamespaceAudit(evidence.catalog,subject.pluginId,key,this.config);
   if(access.identity!==p.identity||access.revision!==p.revision)throw Error('archive authorization binding mismatch');
   return withTrustedDatabase(this.config,p.identity,async session=>{
    // Recheck expiry after acquiring the database lock, in the host scope.
    authorizeResourceAccess(subject,key,operation,evidence);
    await audit(session,checks.checksSql);
    await assertArchiveTable(session,p.schema,this.config.admin);
    return fn(session,table(p.schema),subject.installationId);
   });
  });
 }
 async read(principal:ResourcePrincipal,key:string):Promise<ArchiveSnapshot>{
  return this.transaction(principal,key,'read',async(session,T,instance)=>{
   const row=readRow((await session.query('SELECT slot,revision,archive FROM '+T+' LIMIT 2')).rows);
   return {version:instance+':'+row.revision,archive:row.archive};
  });
 }
 async compareAndSwap(principal:ResourcePrincipal,key:string,expected:string,candidate:Buffer):Promise<ArchiveWriteResult>{
  if(typeof expected!=='string'||!tokenPattern.test(expected)||!expected.split(':').every(v=>uuid.test(v)))throw Error('invalid archive version');
  const bytes=checkedBytes(candidate);
  try{
   return await this.transaction(principal,key,'compare-and-swap',async(session,T,instance)=>{
    const row=readRow((await session.query('SELECT slot,revision,archive FROM '+T+' LIMIT 2 FOR UPDATE')).rows);
    if(expected!==instance+':'+row.revision)return {status:'conflict' as const};
    const next=randomUUID();
    const q=await session.query('UPDATE '+T+' SET revision=$2,archive=$3 WHERE slot=1 AND revision=$1 RETURNING revision',[row.revision,next,bytes]);
    if(q.rows.length!==1||q.rows[0].revision!==next)throw Error('archive update result mismatch');
    return {status:'updated' as const,version:instance+':'+next};
   });
  }catch(e){
   if(e instanceof DatabaseCommitUncertainError)return {status:'outcome-unknown'};
   throw e;
  }
 }
}
