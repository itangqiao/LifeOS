// Explicit operator-only fresh database initialization. Never run from the web API.
import {readFile} from 'node:fs/promises';
import {createPool,checkRuntime} from './auth.mjs';

const mode=process.argv[2];
if(!['check','initialize-empty'].includes(mode)||process.argv.length!==3)throw Error('usage: initialize.mjs check | initialize-empty');
const env=process.env;
let admin,business,auth,client,stage='configuration';
try{
 admin=createPool(env.WEBDECK_ADMIN_DATABASE_URL);
 business=createPool(env.WEBDECK_DATABASE_URL);
 auth=createPool(env.WEBDECK_AUTH_DATABASE_URL,true);
 stage='runtime_roles';
 await checkRuntime(business,'webdeck_runtime');
 await checkRuntime(auth,'webdeck_auth_runtime');
 client=await admin.connect();
 stage='database_identity';
 const q=await client.query(`SELECT current_database() AS db,current_user AS role,session_user AS session,
   current_setting('server_version_num')::int AS version,
   pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=current_database()`);
 const r=q.rows[0];
 if(q.rows.length!==1||r.db!=='webdeck'||r.role!==r.session||r.role!==r.owner||
    ['webdeck_runtime','webdeck_auth_runtime'].includes(r.role)||r.version<170000||r.version>=180000)throw Error('dedicated PG17 owner connection required');
 stage='database_preflight';
 await client.query('BEGIN');
 await client.query("SELECT pg_advisory_xact_lock(184630273, 126)");
 const schemas=await client.query("SELECT nspname FROM pg_namespace WHERE nspname NOT IN ('public','information_schema','pg_catalog','pg_toast')");
 const publicObjects=await client.query("SELECT 1 FROM pg_depend WHERE refclassid='pg_namespace'::regclass AND refobjid=(SELECT oid FROM pg_namespace WHERE nspname='public') LIMIT 1");
 const publicAccess=await client.query("SELECT 1 FROM pg_roles WHERE rolname IN ('webdeck_runtime','webdeck_auth_runtime') AND (has_schema_privilege(rolname,'public','USAGE') OR has_schema_privilege(rolname,'public','CREATE')) LIMIT 1");
 if(publicAccess.rowCount)throw Error('public schema privileges must be revoked');
 if(schemas.rowCount||publicObjects.rowCount)throw Error('database is not empty; preserve existing schemas');
 const roles=await client.query("SELECT rolname,rolinherit FROM pg_roles WHERE rolname IN ('webdeck_runtime','webdeck_auth_runtime')");
 const memberships=await client.query("SELECT 1 FROM pg_auth_members WHERE member IN (SELECT oid FROM pg_roles WHERE rolname IN ('webdeck_runtime','webdeck_auth_runtime')) LIMIT 1");
 if(roles.rowCount!==2||roles.rows.some(x=>x.rolinherit)||memberships.rowCount)throw Error('restricted independent runtime roles required');
 if(mode==='initialize-empty'){
   stage='business_migrations';
   // All three fixed existing migrations in one transaction; strip only their exact outer wrappers.
   const files=['0001-workspace.sql','0002-appearance.sql','0003-tile-size.sql'];
   for(const file of files){
     const sql=await readFile(new URL('../../plugins/webdeck/server/migrations/'+file,import.meta.url),'utf8');
     const match=sql.match(/^(?:--[^\n]*\n)*BEGIN;\s*([\s\S]*?)\s*COMMIT;\s*$/);
     if(!match)throw Error('unexpected migration wrapper');
     await client.query(match[1]);
   }
   stage='auth_schema';
   await client.query('CREATE SCHEMA webdeck_auth AUTHORIZATION CURRENT_USER; REVOKE ALL ON SCHEMA webdeck_auth FROM PUBLIC');
   await client.query('COMMIT');
   console.log('WebDeck business schema and empty auth schema initialized; run provision migrate and create-user explicitly.');
 }else{
   await client.query('ROLLBACK');
   console.log('WebDeck fresh PG17 database and runtime roles ready for initialization.');
 }
}catch{
 if(client)await client.query('ROLLBACK').catch(()=>{});
 console.error('WebDeck initialization blocked at '+stage+'; check dedicated configuration and preserve existing data.');
 process.exitCode=1;
}finally{
 if(client)client.release();
 await Promise.allSettled([admin?.end(),business?.end(),auth?.end()]);
}
