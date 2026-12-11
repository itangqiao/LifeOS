import {constants} from 'node:fs';
import {open,realpath,lstat} from 'node:fs/promises';
import {isAbsolute,resolve} from 'node:path';
import type {DatabaseSession,TrustedDatabase} from './database-transaction.ts';

/** First operator configuration profile: local Unix socket, dedicated
 * database/admin, peer authentication configured by the operator. No URL,
 * passwords, arbitrary driver options or remote endpoint supplied by plugins. */
export type LocalDatabaseConfiguration={schema:1;socketDirectory:string;port:number;database:string;admin:string;databaseOid:string;systemIdentifier:string};
const fields=['schema','socketDirectory','port','database','admin','databaseOid','systemIdentifier'];
const identifier=/^[a-z][a-z0-9_]{0,62}$/;
const decimal=/^[1-9][0-9]{0,19}$/;
export function parseLocalDatabaseConfiguration(raw:unknown):LocalDatabaseConfiguration{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==fields.length||fields.some(k=>!Object.hasOwn(raw,k)))throw Error('invalid local database configuration');
 const c=raw as LocalDatabaseConfiguration;
 if(c.schema!==1||typeof c.socketDirectory!=='string'||!isAbsolute(c.socketDirectory)||resolve(c.socketDirectory)!==c.socketDirectory||c.socketDirectory==='/'||c.socketDirectory.length>90||!/^\/[a-zA-Z0-9_.\/-]+$/.test(c.socketDirectory)||
 !Number.isInteger(c.port)||c.port<1||c.port>65535||
 typeof c.database!=='string'||!identifier.test(c.database)||typeof c.admin!=='string'||!identifier.test(c.admin)||
 typeof c.databaseOid!=='string'||!decimal.test(c.databaseOid)||BigInt(c.databaseOid)>4294967295n||
 typeof c.systemIdentifier!=='string'||!decimal.test(c.systemIdentifier)||BigInt(c.systemIdentifier)>18446744073709551615n)throw Error('invalid local database configuration');
 return {schema:1,socketDirectory:c.socketDirectory,port:c.port,database:c.database,admin:c.admin,databaseOid:c.databaseOid,systemIdentifier:c.systemIdentifier};
}
/** Explicit local operator path, private regular file owned by the current
 * account. No environment fallback, symlink, hardlink, FIFO or broad access.
 * The path and parent directory are trusted host configuration. */
export async function readLocalDatabaseConfiguration(path:string){
 if(!isAbsolute(path)||typeof process.getuid!=='function')throw Error('absolute local configuration path and Unix owner required');
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=await fd.stat();
  if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>4096)throw Error('unsafe database configuration file');
  const bytes=Buffer.alloc(4097);let total=0;
  while(total<bytes.length){
   const {bytesRead}=await fd.read(bytes,total,bytes.length-total,null);
   if(!bytesRead)break;total+=bytesRead;
  }
  if(total>4096)throw Error('database configuration exceeds size limit');
  return parseLocalDatabaseConfiguration(JSON.parse(bytes.subarray(0,total).toString('utf8')));
 }finally{await fd.close();}
}
export type LocalDatabaseConnector=(endpoint:Readonly<{socketDirectory:string;port:number;database:string;admin:string}>)=>Promise<DatabaseSession>;
/** The caller owns the actual driver and credentials (peer authentication).
 * Only the validated endpoint reaches it; withTrustedDatabase separately
 * checks live server identity. No driver is installed by this module. */
export async function bindLocalDatabaseConfiguration(raw:unknown,connector:LocalDatabaseConnector):Promise<TrustedDatabase>{
 const c=parseLocalDatabaseConfiguration(raw),s=await lstat(c.socketDirectory);
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(c.socketDirectory)!==c.socketDirectory)throw Error('unsafe database socket directory');
 const endpoint=Object.freeze({socketDirectory:c.socketDirectory,port:c.port,database:c.database,admin:c.admin});
 return Object.freeze({database:c.database,admin:c.admin,databaseOid:c.databaseOid,systemIdentifier:c.systemIdentifier,connect:()=>connector(endpoint)});
}
