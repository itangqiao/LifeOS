// Explicit offline operator tool. Admin URL is never read by the HTTP service.
import {getMigrations} from 'better-auth/db/migration';
import {authInstance,createAuthOptions,createPool,configuredOrigin} from './auth.mjs';
import {uuid} from '../../plugins/webdeck/core/model.ts';

const env=process.env,mode=process.argv[2];
if(!['migrate','create-user'].includes(mode))throw Error('usage: provision.mjs migrate | create-user (JSON on stdin)');
const baseURL=configuredOrigin(env.LIFEOS_HTTPS_ORIGIN),secret=env.WEBDECK_AUTH_SECRET,pool=createPool(env.WEBDECK_ADMIN_DATABASE_URL,true);
let stage='database_identity';
try{
 const identity=(await pool.query('SELECT current_database() AS db,current_user AS role')).rows[0];
 if(identity.db!=='webdeck'||['webdeck_runtime','webdeck_auth_runtime'].includes(identity.role))throw Error('migration owner required');
 if(mode==='migrate'){
  // Schema must already be created by operator; additive migrations from pinned library.
  stage='auth_migration';
  const migrations=await getMigrations(createAuthOptions({baseURL,secret,database:pool}));
  await migrations.runMigrations();
  await pool.query('GRANT USAGE ON SCHEMA webdeck_auth TO webdeck_auth_runtime; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA webdeck_auth TO webdeck_auth_runtime; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA webdeck_auth TO webdeck_auth_runtime');
  console.log('WebDeck auth migration completed');
 }else{
  stage='read_account_input';
  const chunks=[];let bytes=0;
  for await(const chunk of process.stdin){bytes+=chunk.length;if(bytes>16384)throw Error('input too large');chunks.push(chunk);}
  const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(typeof input.email!=='string'||typeof input.name!=='string'||typeof input.password!=='string'||input.password.length<12||input.password.length>128)throw Error('invalid user input');
  // Explicit one-off account provisioning, no public sign-up route. A failed workspace
  // insert requires operator reconciliation; never auto-link an existing email.
  const auth=authInstance({baseURL,secret,database:pool,bootstrap:true});
  stage='create_auth_account';
  const result=await auth.api.signUpEmail({body:{email:input.email,name:input.name,password:input.password}});
  stage='provision_workspace';
  const id=uuid(result.user.id);
  await pool.query('INSERT INTO webdeck.workspace(owner_id) VALUES($1)',[id]);
  console.log('WebDeck account and workspace provisioned');
 }
}catch{console.error('WebDeck provisioning failed at '+stage+'; inspect operator configuration and reconcile any orphan account privately');process.exitCode=1;}
finally{await pool.end();}
