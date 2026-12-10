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

export type DatabaseNamespaceAudit={identity:string;checksSql:string};
/** Read-only PostgreSQL catalog check plan. Expected database/admin come from
 * trusted operator configuration. Execute via a dedicated admin connection;
 * this snapshot is not an authorization or a substitute for locked recheck. */
export function planDatabaseNamespaceAudit(records:readonly CatalogWriteRecord[],pluginId:string,key:string,expected:{database:string;admin:string}):DatabaseNamespaceAudit{
 const p=planDatabaseNamespace(records,pluginId,key);
 // Restricted identifiers deliberately avoid interpolating arbitrary SQL.
 for(const x of [expected.database,expected.admin])ident(x);
 const S="'"+p.schema+"'",R="'"+p.role+"'",M="'"+p.ownerMarker+"'",D="'"+expected.database+"'",A="'"+expected.admin+"'";
 const checksSql=[
 "WITH ns AS (SELECT * FROM pg_namespace WHERE nspname="+S+"), rr AS (SELECT * FROM pg_roles WHERE rolname="+R+"),",
 "admin AS (SELECT oid FROM pg_roles WHERE rolname="+A+")",
 "SELECT json_build_object(",
 "'connection',current_database()="+D+" AND current_user="+A+" AND session_user="+A+",",
 "'schemaOwner',COALESCE((SELECT nspowner=(SELECT oid FROM admin) AND obj_description(oid,'pg_namespace')="+M+" FROM ns),false),",
 "'roleOwner',COALESCE((SELECT shobj_description(oid,'pg_authid')="+M+" FROM rr),false),",
 "'roleFlags',COALESCE((SELECT NOT (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolbypassrls) FROM rr),false),",
 "'memberships',NOT EXISTS(SELECT 1 FROM pg_auth_members m JOIN rr ON m.member=rr.oid OR m.roleid=rr.oid),",
 "'databasePrivileges',COALESCE((SELECT NOT has_database_privilege(rr.oid,current_database(),'CREATE,TEMP') FROM rr),false),",
 "'schemaPrivileges',COALESCE((SELECT has_schema_privilege(rr.oid,ns.oid,'USAGE') AND NOT has_schema_privilege(rr.oid,ns.oid,'CREATE') FROM rr CROSS JOIN ns),false),",
 "'schemaAcl',NOT EXISTS(SELECT 1 FROM ns CROSS JOIN LATERAL aclexplode(COALESCE(ns.nspacl,acldefault('n',ns.nspowner))) acl WHERE acl.grantee<>ns.nspowner AND (acl.grantee IS DISTINCT FROM (SELECT oid FROM rr) OR acl.privilege_type<>'USAGE' OR acl.is_grantable)),",
 "'foreignSchemas',NOT EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN rr WHERE n.nspname<>"+S+" AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_' AND has_schema_privilege(rr.oid,n.oid,'USAGE,CREATE')),",
 "'relationOwnership',NOT EXISTS(SELECT 1 FROM pg_class c JOIN ns ON c.relnamespace=ns.oid WHERE c.relkind IN ('r','p','S','v','m','f') AND (c.relowner IS DISTINCT FROM (SELECT oid FROM admin) OR c.relkind NOT IN ('r','p','S'))),",
 "'relationAcl',NOT EXISTS(SELECT 1 FROM pg_class c JOIN ns ON c.relnamespace=ns.oid CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 's'::\"char\" ELSE 'r'::\"char\" END,c.relowner))) acl WHERE c.relkind IN ('r','p','S') AND acl.grantee<>c.relowner AND (acl.grantee IS DISTINCT FROM (SELECT oid FROM rr) OR acl.is_grantable OR (c.relkind='S' AND acl.privilege_type NOT IN ('USAGE','SELECT')) OR (c.relkind<>'S' AND acl.privilege_type NOT IN ('SELECT','INSERT','UPDATE','DELETE')))),",
 "'noRoutines',NOT EXISTS(SELECT 1 FROM pg_proc p JOIN ns ON p.pronamespace=ns.oid),",
 "'columnAcl',NOT EXISTS(SELECT 1 FROM pg_class c JOIN ns ON c.relnamespace=ns.oid JOIN pg_attribute a ON a.attrelid=c.oid CROSS JOIN LATERAL aclexplode(a.attacl) acl WHERE a.attnum>0 AND NOT a.attisdropped AND acl.grantee<>c.relowner),",
 "'defaultAcl',NOT EXISTS(SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) acl WHERE (d.defaclnamespace=(SELECT oid FROM ns) OR (d.defaclnamespace=0 AND d.defaclrole=(SELECT oid FROM admin))) AND (d.defaclrole IS DISTINCT FROM (SELECT oid FROM admin) OR (acl.grantee<>d.defaclrole AND (d.defaclnamespace=0 OR acl.grantee IS DISTINCT FROM (SELECT oid FROM rr) OR acl.is_grantable OR NOT ((d.defaclobjtype='r' AND acl.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE')) OR (d.defaclobjtype='S' AND acl.privilege_type IN ('USAGE','SELECT'))))))),",
 "'relationBehavior',NOT EXISTS(SELECT 1 FROM pg_class c JOIN ns ON c.relnamespace=ns.oid WHERE c.relkind IN ('r','p') AND (c.relrowsecurity OR c.relforcerowsecurity OR c.relispartition OR c.relkind='p' OR EXISTS(SELECT 1 FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal) OR EXISTS(SELECT 1 FROM pg_rewrite w WHERE w.ev_class=c.oid) OR EXISTS(SELECT 1 FROM pg_inherits i WHERE i.inhrelid=c.oid OR i.inhparent=c.oid) OR EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attgenerated<>''))),",
 "'foreignRelationAcl',NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN rr WHERE n.nspname<>"+S+" AND n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname !~ '^pg_' AND CASE WHEN c.relkind='S' THEN has_sequence_privilege(rr.oid,c.oid,'USAGE,SELECT,UPDATE') WHEN c.relkind IN ('r','p','v','m','f') THEN has_table_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR has_any_column_privilege(rr.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES') ELSE false END)",
 ");"
 ].join('\n');
 return {identity:p.identity,checksSql};
}
const auditKeys=['connection','schemaOwner','roleOwner','roleFlags','memberships','databasePrivileges','schemaPrivileges','schemaAcl','foreignSchemas','relationOwnership','relationAcl','noRoutines','columnAcl','defaultAcl','relationBehavior','foreignRelationAcl'] as const;
export function assertDatabaseNamespaceAudit(raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==auditKeys.length)throw Error('invalid database namespace audit');
 const checks=raw as Record<string,unknown>;
 const failed=auditKeys.filter(k=>checks[k]!==true);
 if(failed.length)throw Error('database namespace audit failed: '+failed.join(', '));
 return {verified:true as const};
}
