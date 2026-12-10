import {createHash} from 'node:crypto';
import {planDatabaseNamespace,planDatabaseNamespaceAudit,assertDatabaseNamespaceAudit} from './database-namespace.ts';
import type {CatalogWriteRecord} from './catalog-write-plan.ts';
import {withTrustedDatabase,type TrustedDatabase,type DatabaseSession} from './database-transaction.ts';
type ColumnType='integer'|'text'|'boolean';
type Operation={kind:'create-table';table:string;columns:{name:string;type:ColumnType}[]}|{kind:'add-column';table:string;column:{name:string;type:ColumnType}};
export type DatabaseMigration={version:number;operations:Operation[]};
const marker='lifeos:kernel:migrations:v1';
const ledger='lifeos_migrations';
const name=(v:unknown)=>{
 if(typeof v!=='string'||! /^[a-z][a-z0-9_]{0,62}$/.test(v)||v===ledger||v.startsWith('pg_'))throw Error('invalid migration identifier');
 return '"'+v+'"';
};
function column(c:{name:string;type:ColumnType}){
 if(!c||!['integer','text','boolean'].includes(c.type)||Object.keys(c).length!==2)throw Error('unsupported migration column');
 return name(c.name)+' '+c.type;
}
/** Deliberately narrow additive migration prototype. No raw SQL, destructive
 * operations, user-defined routines or privilege changes. Not Drizzle's
 * migration runner; future integration must preserve its ownership checks. */
export function compileDatabaseMigrations(schema:string,items:readonly DatabaseMigration[]){
 const S=name(schema);
 if(items.length>100)throw Error('too many migrations');
 return items.map((m,i)=>{
  if(m.version!==i+1||!Array.isArray(m.operations)||!m.operations.length||m.operations.length>32||Object.keys(m).length!==2)throw Error('migration versions must be contiguous');
  const statements=m.operations.map(op=>{
   const target=S+'.'+name(op.table);
   if(op.kind==='create-table'){
    if(Object.keys(op).length!==3||!Array.isArray(op.columns)||!op.columns.length||op.columns.length>64||new Set(op.columns.map(c=>c.name)).size!==op.columns.length)throw Error('invalid migration table');
    return 'CREATE TABLE '+target+' ('+op.columns.map(column).join(', ')+')';
   }
   if(op.kind==='add-column'&&Object.keys(op).length===3)return 'ALTER TABLE '+target+' ADD COLUMN '+column(op.column);
   throw Error('unsupported migration operation');
  });
  return {version:m.version,digest:createHash('sha256').update(JSON.stringify(statements)).digest('hex'),statements};
 });
}
async function audit(session:DatabaseSession,checksSql:string){
 const q=await session.query(checksSql);
 if(q.rows.length!==1)throw Error('invalid database audit result');
 assertDatabaseNamespaceAudit(Object.values(q.rows[0])[0]);
}
/** Apply only to already-provisioned namespaces with valid ownership.
 * New ledger is explicit, never implicitly adopted on reinstall. Trusted
 * catalog/approval callers must authorize the resource before invocation. */
export async function migrateDatabaseResource(config:TrustedDatabase,records:readonly CatalogWriteRecord[],pluginId:string,key:string,items:readonly DatabaseMigration[],mode:'initialize'|'resume'){
 if(mode!=='initialize'&&mode!=='resume')throw Error('explicit migration mode required');
 const p=planDatabaseNamespace(records,pluginId,key);
 const checks=planDatabaseNamespaceAudit(records,pluginId,key,config);
 const migrations=compileDatabaseMigrations(p.schema,items),S=name(p.schema),L=S+'."'+ledger+'"',R=name(p.role);
 return withTrustedDatabase(config,p.identity,async session=>{
  await audit(session,checks.checksSql);
  const existing=await session.query("SELECT to_regclass($1) IS NOT NULL AS present",[p.schema+'.'+ledger]);
  if(existing.rows.length!==1||typeof existing.rows[0].present!=='boolean')throw Error('invalid ledger observation');
  if(mode==='initialize'){
   if(existing.rows[0].present)throw Error('migration ledger already exists; explicit resume required');
   // New ledger is initialized only on an otherwise empty namespace.
   const objects=await session.query("SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1",[p.schema]);
   if(objects.rows.length!==1||objects.rows[0].count!==0)throw Error('refusing to claim existing database objects');
   await session.query('CREATE TABLE '+L+' (version integer PRIMARY KEY CHECK(version>0), digest text NOT NULL CHECK(length(digest)=64))');
   await session.query('REVOKE ALL ON TABLE '+L+' FROM PUBLIC, '+R);
   await session.query("COMMENT ON TABLE "+L+" IS '"+marker+"'");
  }else if(!existing.rows[0].present)throw Error('migration ledger missing; manual verification required');
  const ledgerEvidence=await session.query(
   "SELECT c.relkind='r' AND c.relowner=(SELECT oid FROM pg_roles WHERE rolname=$2) AND obj_description(c.oid,'pg_class')=$3 AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity AND NOT EXISTS(SELECT 1 FROM aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee<>c.relowner) AND NOT EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal) AS valid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relname='lifeos_migrations'",
   [p.schema,config.admin,marker]);
  if(ledgerEvidence.rows.length!==1||ledgerEvidence.rows[0].valid!==true)throw Error('migration ledger ownership or ACL mismatch');
  const history=await session.query('SELECT version,digest FROM '+L+' ORDER BY version');
  if(history.rows.length>migrations.length)throw Error('migration downgrade refused');
  for(let i=0;i<history.rows.length;i++){
   if(history.rows[i].version!==migrations[i].version||history.rows[i].digest!==migrations[i].digest)throw Error('migration history mismatch');
  }
  for(const m of migrations.slice(history.rows.length)){
   for(const sql of m.statements)await session.query(sql);
   await session.query('INSERT INTO '+L+' (version,digest) VALUES ($1,$2)',[m.version,m.digest]);
  }
  await audit(session,checks.checksSql);
  return {identity:p.identity,retention:'business' as const,previous:history.rows.length,applied:migrations.length-history.rows.length,version:migrations.length};
 });
}
