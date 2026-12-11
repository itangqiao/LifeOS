import {betterAuth} from 'better-auth';
import pg from 'pg';
const {Pool}=pg;
import {createAuthOptions} from '../../plugins/webdeck/server/auth-options.mjs';
export {configuredOrigin,createAuthOptions} from '../../plugins/webdeck/server/auth-options.mjs';
export function authInstance(config){return betterAuth(createAuthOptions(config));}
export function createPool(connectionString,authSchema=false){
 const u=new URL(connectionString);
 if(!['postgres:','postgresql:'].includes(u.protocol)||u.pathname!=='/webdeck'||u.search||u.hash)throw Error('dedicated WebDeck database URL required');
 return new Pool({connectionString,max:5,connectionTimeoutMillis:3000,idleTimeoutMillis:10000,options:authSchema?'-c search_path=webdeck_auth':'-c search_path=pg_catalog'});
}
export async function checkRuntime(pool,role){
 const q=await pool.query('SELECT current_database() AS db,current_user AS role,session_user AS session,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolreplication FROM pg_roles WHERE rolname=current_user');
 const r=q.rows[0];
 if(q.rows.length!==1||r.db!=='webdeck'||r.role!==role||r.session!==role||r.rolsuper||r.rolbypassrls||r.rolcreatedb||r.rolcreaterole||r.rolreplication)throw Error('invalid database runtime identity');
}
export function repositoryDatabase(pool){return {database:'webdeck',connect:async()=>{const c=await pool.connect();return {query:(sql,values)=>c.query(sql,values),close:async()=>{c.release(true);}};}};}
