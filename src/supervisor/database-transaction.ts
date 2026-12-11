import {createHash} from 'node:crypto';
/** Adapter contract: one pinned PostgreSQL client, not pool.query. Only
 * trusted kernel callers may provide a connection factory; no plugin SQL. */
export type DatabaseSession={
 query(sql:string,values?:unknown[]):Promise<{rows:Record<string,unknown>[]}>;
 close():Promise<void>;
};
export type DatabaseCleanupEvent={stage:'rollback'|'close';outcome:'committed'|'not-committed'|'unknown'};
export type TrustedDatabase={database:string;admin:string;databaseOid:string;systemIdentifier:string;connect:()=>Promise<DatabaseSession>;onCleanupFailure?:(event:DatabaseCleanupEvent)=>void};
export class DatabaseCommitUncertainError extends Error{
 constructor(cause:unknown){super('database commit outcome uncertain; re-audit before retry',{cause});this.name='DatabaseCommitUncertainError';}
}
function reportCleanup(config:TrustedDatabase,event:DatabaseCleanupEvent){
 // A diagnostic must never replace the primary result, and must not log
 // raw driver errors (which can contain queries, credentials or data).
 try{
  if(config.onCleanupFailure)config.onCleanupFailure(event);
  else console.warn('database cleanup failure',event.stage,event.outcome);
 }catch{/* diagnostic sink cannot affect transaction outcome */}
}
const safeName=/^[a-z][a-z0-9_]{0,62}$/;
const decimal=/^[1-9][0-9]{0,19}$/;
export function databaseResourceLock(identity:string){
 return createHash('sha256').update('lifeos:database:lock:v1:'+identity).digest().readBigInt64BE(0).toString();
}
/** Verify a dedicated database and its cluster identity before locking.
 * Transaction-scoped locks serialize cooperating kernel resource operations.
 * A lost commit acknowledgement is ambiguous: reconnect and re-audit,
 * never blindly replay an arbitrary write. No automatic retry. */
export async function withTrustedDatabase<T>(config:TrustedDatabase,identity:string,fn:(session:DatabaseSession)=>Promise<T>):Promise<T>{
 if(!safeName.test(config.database)||!safeName.test(config.admin)||!decimal.test(config.databaseOid)||!decimal.test(config.systemIdentifier))throw Error('invalid trusted database configuration');
 const session=await config.connect();
 let begun=false,committing=false,committed=false;
 try{
  await session.query('BEGIN');begun=true;
  await session.query("SET LOCAL search_path = pg_catalog; SET LOCAL lock_timeout = '2s'; SET LOCAL statement_timeout = '15s'; SET LOCAL idle_in_transaction_session_timeout = '20s'");
  const result=await session.query("SELECT current_database() AS database, current_user AS admin, session_user AS session, (SELECT oid::text FROM pg_database WHERE datname=current_database()) AS oid, (pg_control_system()).system_identifier::text AS cluster");
  const observed=result.rows[0];
  if(result.rows.length!==1||observed.database!==config.database||observed.admin!==config.admin||observed.session!==config.admin||observed.oid!==config.databaseOid||observed.cluster!==config.systemIdentifier)throw Error('trusted database identity mismatch');
  const lock=await session.query('SELECT pg_try_advisory_xact_lock($1::bigint) AS locked',[databaseResourceLock(identity)]);
  if(lock.rows.length!==1||lock.rows[0].locked!==true)throw Error('database resource transaction busy');
  const value=await fn(session);
  committing=true;await session.query('COMMIT');committed=true;begun=false;
  return value;
 }catch(e){
  if(begun)try{await session.query('ROLLBACK');}catch{reportCleanup(config,{stage:'rollback',outcome:committing?'unknown':'not-committed'});}
  if(committing)throw new DatabaseCommitUncertainError(e);
  throw e;
 }finally{
  try{await session.close();}catch{
   reportCleanup(config,{stage:'close',outcome:committed?'committed':committing?'unknown':'not-committed'});
  }
 }
}
