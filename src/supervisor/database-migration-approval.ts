import {createHash,verify,type KeyObject} from 'node:crypto';
import {planDatabaseNamespace} from './database-namespace.ts';
import {compileDatabaseMigrations,migrateDatabaseResource,type DatabaseMigration} from './database-migrations.ts';
import type {CatalogWriteRecord} from './catalog-write-plan.ts';
import type {TrustedDatabase} from './database-transaction.ts';

type Mode='initialize'|'resume';
const sha=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
/** Sign an exact host-prepared migration plan with an operator-controlled
 * Ed25519 key. The key and current approval state are resolved by the host,
 * never from a plugin package or request. Signatures do not replace locks. */
export function migrationApprovalPayload(config:TrustedDatabase,records:readonly CatalogWriteRecord[],pluginId:string,key:string,items:readonly DatabaseMigration[],mode:Mode){
 if(mode!=='initialize'&&mode!=='resume')throw Error('explicit migration mode required');
 const p=planDatabaseNamespace(records,pluginId,key);
 const target=records.find(r=>r.manifest.id===pluginId)!;
 if(target.desiredEnabled)throw Error('disable plugin before database migration');
 const compiled=compileDatabaseMigrations(p.schema,items);
 return {schema:1,identity:p.identity,revision:p.revision,manifestHash:p.manifestHash,
  database:config.database,admin:config.admin,databaseOid:config.databaseOid,systemIdentifier:config.systemIdentifier,
  mode,migrationsHash:sha(compiled.map(m=>({version:m.version,digest:m.digest})))};
}
export type MigrationApproval={approvalId:string;state:'approved'|'revoked';expiresAt:number;signature:string};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export function migrationApprovalBytes(payload:ReturnType<typeof migrationApprovalPayload>,approval:Pick<MigrationApproval,'approvalId'|'expiresAt'>){
 if(!uuid.test(approval.approvalId)||!Number.isSafeInteger(approval.expiresAt)||approval.expiresAt<=0)throw Error('invalid migration approval metadata');
 return Buffer.from(JSON.stringify({domain:'lifeos:database:migration-approval:v1',approvalId:approval.approvalId,expiresAt:approval.expiresAt,payload}),'utf8');
}
export function assertMigrationApproval(payload:ReturnType<typeof migrationApprovalPayload>,approval:MigrationApproval|undefined,key:KeyObject,now=Date.now()){
 if(!approval||approval.state!=='approved'||!Number.isSafeInteger(now)||!Number.isSafeInteger(approval.expiresAt)||approval.expiresAt<=now)throw Error('active migration approval required');
 if(key.type!=='public'||key.asymmetricKeyType!=='ed25519'||typeof approval.signature!=='string'||! /^[A-Za-z0-9+/]{86}==$/.test(approval.signature))throw Error('invalid migration approval signature');
 const signature=Buffer.from(approval.signature,'base64');
 if(signature.length!==64||signature.toString('base64')!==approval.signature||!verify(null,migrationApprovalBytes(payload,approval),key,signature))throw Error('migration approval does not match current plan');
}
/** Internal adapter contract. withCurrent MUST hold authoritative catalog,
 * approval and lifecycle exclusion through callback/commit. No production
 * implementation yet; fixture implementations cannot grant live access. */
export type MigrationAuthority={withCurrent<T>(run:(evidence:{records:readonly CatalogWriteRecord[];approval:MigrationApproval|undefined;operatorKey:KeyObject;stopped:boolean})=>Promise<T>):Promise<T>};
export async function migrateWithApproval(config:TrustedDatabase,authority:MigrationAuthority,pluginId:string,key:string,items:readonly DatabaseMigration[],mode:Mode){
 // Copy the request before crossing the asynchronous authority boundary;
 // signature and execution must use the same immutable-by-ownership plan.
 const requested=structuredClone(items);
 return authority.withCurrent(async evidence=>{
  if(evidence.stopped!==true)throw Error('verified stopped migration target required');
  const payload=migrationApprovalPayload(config,evidence.records,pluginId,key,requested,mode);
  assertMigrationApproval(payload,evidence.approval,evidence.operatorKey);
  return migrateDatabaseResource(config,evidence.records,pluginId,key,requested,mode);
 });
}
