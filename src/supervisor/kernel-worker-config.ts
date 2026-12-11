import {constants} from 'node:fs';
import {open,lstat,realpath} from 'node:fs/promises';
import {resolve,isAbsolute} from 'node:path';

export const QUEUE_DATABASE='lifeos_queue';
export const QUEUE_ROLE='lifeos_queue';
export const QUEUE_SCHEMA='lifeos_jobs';
export const QUEUE_VERSION='12.41.0';
export type WorkerConfiguration={schema:1;pluginRoot:string;dependencyDirectory:string;socketDirectory:string;port:number;databaseOid:string;systemIdentifier:string};
const keys=['schema','pluginRoot','dependencyDirectory','socketDirectory','port','databaseOid','systemIdentifier'];
const decimal=/^[1-9][0-9]{0,19}$/;
function absolutePath(x:unknown,max:number):x is string{
 return typeof x==='string'&&x.length<=max&&x!=='/'&&isAbsolute(x)&&resolve(x)===x&&!/[\x00-\x1f\x7f]/.test(x);
}
export function parseWorkerConfiguration(raw:unknown):WorkerConfiguration{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==keys.length||keys.some(k=>!Object.hasOwn(raw,k)))throw Error('invalid worker configuration');
 const c=raw as WorkerConfiguration;
 if(c.schema!==1||!absolutePath(c.pluginRoot,4096)||!absolutePath(c.dependencyDirectory,4096)||!absolutePath(c.socketDirectory,90)||!Number.isInteger(c.port)||c.port<1||c.port>65535||
 typeof c.databaseOid!=='string'||!decimal.test(c.databaseOid)||BigInt(c.databaseOid)>4294967295n||typeof c.systemIdentifier!=='string'||!decimal.test(c.systemIdentifier)||BigInt(c.systemIdentifier)>18446744073709551615n)throw Error('invalid worker configuration');
 if([c.pluginRoot,c.dependencyDirectory,c.socketDirectory].some((p,i,a)=>a.some((q,j)=>j!==i&&(p===q||p.startsWith(q+'/')||q.startsWith(p+'/')))))throw Error('worker directories must be independent');
 return {schema:1,pluginRoot:c.pluginRoot,dependencyDirectory:c.dependencyDirectory,socketDirectory:c.socketDirectory,port:c.port,databaseOid:c.databaseOid,systemIdentifier:c.systemIdentifier};
}
export async function assertPrivateWorkerDirectory(path:string){
 const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||typeof process.getuid!=='function'||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('unsafe private worker directory');
}
export async function readWorkerConfiguration(path:string){
 if(!absolutePath(path,4096)||typeof process.getuid!=='function')throw Error('absolute private worker configuration required');
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=await fd.stat();
  if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>4096)throw Error('unsafe worker configuration');
  const bytes=Buffer.alloc(4097);let total=0;
  while(total<bytes.length){const {bytesRead}=await fd.read(bytes,total,bytes.length-total,null);if(!bytesRead)break;total+=bytesRead;}
  if(total>4096)throw Error('worker configuration exceeds size limit');
  const c=parseWorkerConfiguration(JSON.parse(bytes.subarray(0,total).toString('utf8')));
  await assertPrivateWorkerDirectory(c.pluginRoot);await assertPrivateWorkerDirectory(c.dependencyDirectory);
  const socket=await lstat(c.socketDirectory);
  if(!socket.isDirectory()||socket.isSymbolicLink()||await realpath(c.socketDirectory)!==c.socketDirectory)throw Error('unsafe worker socket directory');
  return c;
 }finally{await fd.close();}
}
/** Dedicated local queue database identity. The OS/peer-auth socket owner
 * and database operator are trusted. No arbitrary DSN, user or credentials. */
export function workerConnectionOptions(c:WorkerConfiguration){
 return {host:c.socketDirectory,port:c.port,database:QUEUE_DATABASE,user:QUEUE_ROLE,ssl:false,connectionTimeoutMillis:5000,statement_timeout:10000,application_name:'lifeos-intelligence-worker'};
}
export function assertWorkerDatabaseIdentity(rows:Record<string,unknown>[],c:WorkerConfiguration){
 const x=rows[0];
 if(rows.length!==1||x.database!==QUEUE_DATABASE||x.role!==QUEUE_ROLE||x.session!==QUEUE_ROLE||x.oid!==c.databaseOid||x.cluster!==c.systemIdentifier||
 x.local!==true||x.login!==true||x.superuser!==false||x.createdb!==false||x.createrole!==false||x.replication!==false||x.bypassrls!==false||x.member!==false||x.ownsDatabase!==false||x.canCreate!==true)throw Error('dedicated queue database identity or role mismatch');
}
export const WORKER_IDENTITY_SQL=`SELECT current_database() AS database,current_user AS role,session_user AS session,
 (SELECT oid::text FROM pg_database WHERE datname=current_database()) AS oid,
 (pg_control_system()).system_identifier::text AS cluster,
 inet_server_addr() IS NULL AS local,r.rolcanlogin AS login,r.rolsuper AS superuser,r.rolcreatedb AS createdb,r.rolcreaterole AS createrole,r.rolreplication AS replication,r.rolbypassrls AS bypassrls,
 EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid OR roleid=r.oid) AS member,
 (SELECT datdba=r.oid FROM pg_database WHERE datname=current_database()) AS "ownsDatabase",
 has_database_privilege(current_user,current_database(),'CREATE') AS "canCreate"
 FROM pg_roles r WHERE r.rolname=current_user`;
