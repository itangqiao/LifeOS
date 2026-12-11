import {createHash} from 'node:crypto';
import type {DatabaseSession} from '../../../src/supervisor/database-transaction.ts';
import {uuid,revision,validateMutation,validateWorkspace,type Workspace} from '../core/model.ts';

/** Internal trusted service only. Caller derives principal from verified server session,
 * never an owner supplied by HTTP. Connection factory must use dedicated non-admin runtime.
 * No public endpoint/session adapter yet. RLS is defense in depth, not an auth substitute. */
export type WebDeckDatabase={connect:()=>Promise<DatabaseSession>;database:string};
export type WorkspaceVersion={revision:number;workspace:Workspace};
export type MutationResult={status:'committed'|'replayed'|'conflict';revision:number};
export class WorkspaceUnavailable extends Error{constructor(){super('workspace unavailable');}}
export class OperationReuse extends Error{constructor(){super('operation id reused with different payload');}}
export class WorkspaceCommitUncertain extends Error{constructor(cause:unknown){super('commit acknowledgement uncertain; retry identical operation id and payload',{cause});}}
function parseRevision(v:unknown){const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;return revision(n);}
async function tx<T>(db:WebDeckDatabase,owner:string,write:boolean,work:(s:DatabaseSession)=>Promise<T>):Promise<T>{
 const id=uuid(owner);if(db.database!=='webdeck')throw Error('dedicated webdeck database required');
 const s=await db.connect();let begun=false,committing=false;
 try{
  await s.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');begun=true;
  await s.query("SET LOCAL search_path=pg_catalog; SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='10s'; SET LOCAL idle_in_transaction_session_timeout='15s'");
  const q=await s.query("SELECT current_database() AS db,current_user AS role,session_user AS session,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user");
  const r=q.rows[0];if(q.rows.length!==1||r.db!==db.database||r.role!=='webdeck_runtime'||r.session!=='webdeck_runtime'||r.rolsuper!==false||r.rolbypassrls!==false||r.rolcreatedb!==false||r.rolcreaterole!==false)throw Error('invalid WebDeck database authority');
  await s.query("SELECT set_config('webdeck.owner_id',$1,true)",[id]);
  const value=await work(s);committing=true;await s.query('COMMIT');begun=false;committing=false;return value;
 }catch(e){if(begun)try{await s.query('ROLLBACK');}catch{/* preserve outcome */}if(committing&&write)throw new WorkspaceCommitUncertain(e);throw e;}
 finally{try{await s.close();}catch{/* cleanup never replaces commit outcome */}}
}
async function current(s:DatabaseSession,owner:string,lock=false){const q=await s.query('SELECT revision FROM webdeck.workspace WHERE owner_id=$1'+(lock?' FOR UPDATE':''),[owner]);if(q.rows.length!==1)throw new WorkspaceUnavailable();return parseRevision(q.rows[0].revision);}
export async function readWorkspace(db:WebDeckDatabase,owner:string):Promise<WorkspaceVersion>{return tx(db,owner,false,async s=>{
 const rev=await current(s,owner);
 const boards=(await s.query('SELECT id,name,position,wallpaper FROM webdeck.board WHERE owner_id=$1 ORDER BY position,id',[owner])).rows;
 const folders=(await s.query('SELECT id,board_id AS "boardId",parent_id AS "parentId",name,position,width,height FROM webdeck.folder WHERE owner_id=$1 ORDER BY position,id',[owner])).rows;
 const bookmarks=(await s.query('SELECT id,board_id AS "boardId",folder_id AS "folderId",title,url,position,icon,width,height FROM webdeck.bookmark WHERE owner_id=$1 ORDER BY position,id',[owner])).rows;
 return {revision:rev,workspace:validateWorkspace({boards,folders,bookmarks})};
});}
/** Bounded whole-workspace replacement for first slice. CAS under row lock and
 * immutable operation receipt prevent silent overwrites/replays. Bulk parameterized inserts.
 * Partial CRUD and incremental sync can use same normalized schema in W2. */
export async function mutateWorkspace(db:WebDeckDatabase,owner:string,raw:unknown):Promise<MutationResult>{
 const m=validateMutation(raw),digest=createHash('sha256').update(JSON.stringify({baseRevision:m.baseRevision,workspace:m.workspace})).digest('hex');
 return tx(db,owner,true,async s=>{
  const rev=await current(s,owner,true);
  const old=(await s.query('SELECT digest,revision FROM webdeck.receipt WHERE owner_id=$1 AND operation_id=$2',[owner,m.operationId])).rows[0];
  if(old){if(old.digest!==digest)throw new OperationReuse();return {status:'replayed',revision:parseRevision(old.revision)};}
  if(rev!==m.baseRevision)return {status:'conflict',revision:rev};
  const n=rev+1;revision(n);
  // Explicitly remove children before parent. Deferred self-reference is checked at commit.
  await s.query('DELETE FROM webdeck.bookmark WHERE owner_id=$1',[owner]);await s.query('DELETE FROM webdeck.folder WHERE owner_id=$1',[owner]);await s.query('DELETE FROM webdeck.board WHERE owner_id=$1',[owner]);
  await s.query('INSERT INTO webdeck.board(owner_id,id,name,position,wallpaper) SELECT $1::uuid,x.id,x.name,x.position,x.wallpaper FROM jsonb_to_recordset($2::jsonb) x(id uuid,name text,position integer,wallpaper text)',[owner,JSON.stringify(m.workspace.boards)]);
  await s.query('INSERT INTO webdeck.folder(owner_id,id,board_id,parent_id,name,position,width,height) SELECT $1::uuid,x.id,x."boardId",x."parentId",x.name,x.position,x.width,x.height FROM jsonb_to_recordset($2::jsonb) x(id uuid,"boardId" uuid,"parentId" uuid,name text,position integer,width integer,height integer)',[owner,JSON.stringify(m.workspace.folders)]);
  await s.query('INSERT INTO webdeck.bookmark(owner_id,id,board_id,folder_id,title,url,position,icon,width,height) SELECT $1::uuid,x.id,x."boardId",x."folderId",x.title,x.url,x.position,x.icon,x.width,x.height FROM jsonb_to_recordset($2::jsonb) x(id uuid,"boardId" uuid,"folderId" uuid,title text,url text,position integer,icon text,width integer,height integer)',[owner,JSON.stringify(m.workspace.bookmarks)]);
  await s.query('UPDATE webdeck.workspace SET revision=$2 WHERE owner_id=$1',[owner,n]);
  await s.query('INSERT INTO webdeck.receipt(owner_id,operation_id,digest,revision) VALUES($1,$2,$3,$4)',[owner,m.operationId,digest,n]);
  return {status:'committed',revision:n};
 });
}
