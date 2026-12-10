import { createHash } from 'node:crypto';
import { parseManifest,resourceIdentity } from '../../packages/plugin-sdk/src/index.ts';
import { validatedCatalogOrder,type CatalogWriteRecord } from './catalog-write-plan.ts';
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const identifier=/^[a-z][a-z0-9_]{0,62}$/;
function ident(value:string){
 if(!identifier.test(value))throw Error('invalid PostgreSQL namespace identifier');
 return '"'+value+'"';
}
export type DatabaseNamespacePlan={identity:string;owner:string;resourceKey:string;schema:string;role:string;ownerMarker:string;revision:string;manifestHash:string;retention:'business';provisionSql:string};
/**
 * Internal PostgreSQL provisioning plan, no connection or execution authority.
 * Names derive only from a validated SDK identity, stable across compatible
 * reinstallation/version. Creation is intentionally create-only: existing
 * role/schema collisions fail atomically, never claim or drop retained data.
 * Requires a dedicated, hardened database and trusted migration administrator;
 * the runtime role is NOLOGIN, with no role memberships or schema CREATE.
 */
export function planDatabaseNamespace(records:readonly CatalogWriteRecord[],pluginId:string,key:string):DatabaseNamespacePlan{
 const ordered=validatedCatalogOrder(records);
 const manifest=ordered.find(m=>m.id===pluginId);
 if(!manifest)throw Error('database owner not installed in catalog');
 const resource=manifest.resources.find(r=>r.kind==='database'&&r.key===key&&r.retention==='business');
 if(!resource)throw Error('database resource not declared by owner');
 if(!manifest.capabilities.includes('data.own'))throw Error('database resource requires data.own declaration');
 const record=records.find(r=>r.manifest.id===pluginId)!;
 const identity=resourceIdentity(pluginId,resource),digest=sha(identity);
 const schema='lifeos_d_'+digest.slice(0,48),role='lifeos_r_'+digest.slice(0,48),ownerMarker='lifeos:database:v1:'+digest;
 const S=ident(schema),R=ident(role);
 // Owner comment is a fixed prefix + hex digest; no user text enters SQL.
 const provisionSql=[
  'BEGIN;',
  'CREATE ROLE '+R+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;',
  'CREATE SCHEMA '+S+' AUTHORIZATION CURRENT_USER;',
  'REVOKE ALL ON SCHEMA '+S+' FROM PUBLIC;',
  'GRANT USAGE ON SCHEMA '+S+' TO '+R+';',
  "COMMENT ON SCHEMA "+S+" IS '"+ownerMarker+"';",
  "COMMENT ON ROLE "+R+" IS '"+ownerMarker+"';",
  'ALTER DEFAULT PRIVILEGES IN SCHEMA '+S+' GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO '+R+';',
  'ALTER DEFAULT PRIVILEGES IN SCHEMA '+S+' GRANT USAGE, SELECT ON SEQUENCES TO '+R+';',
  'COMMIT;'
 ].join('\n');
 return {identity,owner:pluginId,resourceKey:key,schema,role,ownerMarker,revision:record.revision,manifestHash:sha(JSON.stringify(parseManifest(manifest))),retention:'business',provisionSql};
}
