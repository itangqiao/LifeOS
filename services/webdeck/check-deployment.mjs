// Read-only operator preflight: no migration, provisioning, service startup or network listener.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {X509Certificate} from 'node:crypto';
import {createSecureContext} from 'node:tls';
import {isIP} from 'node:net';
import {managedWebdeckConfig,checkWebdeckFiles} from '../../src/supervisor/webdeck-process.mjs';
import {parseShellPort} from '../../src/supervisor/shell-port.mjs';
import {createPool,checkRuntime} from './auth.mjs';
const env=process.env,root=fileURLToPath(new URL('../../',import.meta.url));
let pools=[],stage='configuration';
try{
 if(env.LIFEOS_WEBDECK_NATIVE==='1'){
  const {checkNativeDeployment}=await import('../../plugins/webdeck/server/native-runtime.mjs');
  await checkNativeDeployment(env,parseShellPort(env.LIFEOS_SHELL_PORT));
  console.log('LifeOS native deployment preflight passed: host TLS, PG17 roles and initialized schema. No listener started.');
 }else{
 const config=managedWebdeckConfig(env,parseShellPort(env.LIFEOS_SHELL_PORT));
 if(!config.enabled)throw Error('managed opt-in required');
 const issues=[...config.missing];
 if(!issues.length)issues.push(...await checkWebdeckFiles(config.childEnv,root));
 if(issues.length){console.error('Missing deployment requirements: '+issues.join(', '));throw Error('preflight');}
 stage='certificate';
 const key=await readFile(env.WEBDECK_TLS_KEY),cert=await readFile(env.WEBDECK_TLS_CERT);
 createSecureContext({key,cert,minVersion:'TLSv1.2'});
 const x=new X509Certificate(cert),now=Date.now(),host=new URL(env.WEBDECK_ORIGIN).hostname.replace(/^\[|\]$/g,'');
 if(!Number.isFinite(Date.parse(x.validFrom))||!Number.isFinite(Date.parse(x.validTo))||now<Date.parse(x.validFrom)||now>Date.parse(x.validTo)||!(isIP(host)?x.checkIP(host):x.checkHost(host)))throw Error('invalid certificate');
 stage='database';
 const auth=createPool(env.WEBDECK_AUTH_DATABASE_URL,true),business=createPool(env.WEBDECK_DATABASE_URL);pools=[auth,business];
 await checkRuntime(auth,'webdeck_auth_runtime');await checkRuntime(business,'webdeck_runtime');
 for(const [pool,table] of [[auth,'webdeck_auth."user"'],[business,'webdeck.workspace']]){
  const v=await pool.query({text:"SELECT current_setting('server_version_num')::int AS version",query_timeout:2500});
  if(v.rows[0]?.version<170000||v.rows[0]?.version>=180000)throw Error('PG17 required');
  await pool.query({text:'SELECT 1 FROM '+table+' LIMIT 0',query_timeout:2500});
 }
 console.log('WebDeck deployment preflight passed: runtime dependencies, TLS key/certificate hostname and validity, PG17 roles and initialized schema.');
 console.log('Browser trust, DNS resolution, port availability and actual service start still require runtime verification.');
 }
}catch{
 console.error('WebDeck deployment preflight blocked at '+stage+'; verify local configuration. No database changes were performed.');
 process.exitCode=1;
}finally{await Promise.allSettled(pools.map(p=>p.end()));}
