import {betterAuth} from 'better-auth';
import pg from 'pg';
const {Pool}=pg;
export function configuredOrigin(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('WebDeck requires a fixed HTTPS origin');
 return u.origin;
}
export function createAuthOptions({baseURL,secret,database,bootstrap=false}){
 const origin=configuredOrigin(baseURL);
 if(typeof secret!=='string'||secret.length<32)throw Error('WebDeck auth secret must be at least 32 characters');
 return {
  baseURL:origin,basePath:'/api/auth',secret,database,
  trustedOrigins:[origin],
  emailAndPassword:{enabled:true,disableSignUp:!bootstrap,autoSignIn:false,minPasswordLength:12,maxPasswordLength:128},
  advanced:{database:{generateId:'uuid'},useSecureCookies:true,cookiePrefix:'webdeck',ipAddress:{ipAddressHeaders:['x-real-ip']}},
  session:{expiresIn:60*60*24*7,updateAge:60*60*24,cookieCache:{enabled:false}},
  rateLimit:{enabled:true,window:60,max:30,storage:'memory'},
  logger:{disabled:true}
 };
}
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
