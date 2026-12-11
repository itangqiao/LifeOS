import test from 'node:test';
import assert from 'node:assert/strict';
import {managedWebdeckConfig,createWebdeckController,checkWebdeckFiles} from '../src/supervisor/webdeck-process.mjs';
test('managed service requires explicit opt-in and fixed local configuration; credentials stay scoped',async()=>{
 const env={LIFEOS_WEBDECK_MANAGED:'1',LIFEOS_WEBDECK_ORIGIN:'https://deck.webdeck.test:3443',WEBDECK_ORIGIN:'https://deck.webdeck.test:3443',LIFEOS_WEBDECK_PARENT_ORIGIN:'https://lifeos.webdeck.test:3444',WEBDECK_EMBED_PARENT_ORIGIN:'https://lifeos.webdeck.test:3444',WEBDECK_DATABASE_URL:'fixture',WEBDECK_AUTH_DATABASE_URL:'fixture',WEBDECK_AUTH_SECRET:'x'.repeat(32),WEBDECK_TLS_KEY:'key',WEBDECK_TLS_CERT:'cert',WEBDECK_ADMIN_DATABASE_URL:'never pass',SECRET_OTHER:'never pass'};
 assert.equal(managedWebdeckConfig({},3000).enabled,false);
 const c=managedWebdeckConfig(env,3000);assert.deepEqual(c.missing,[]);assert.equal(c.childEnv?.WEBDECK_BIND,'127.0.0.1');assert.equal(Object.hasOwn(c.childEnv!,'WEBDECK_ADMIN_DATABASE_URL'),false);assert.equal(Object.hasOwn(c.childEnv!,'SECRET_OTHER'),false);
 assert.ok(managedWebdeckConfig({...env,WEBDECK_BIND:'0.0.0.0'},3000).missing.length);
 assert.ok(managedWebdeckConfig({...env,WEBDECK_EMBED_PARENT_ORIGIN:undefined},3000).missing.includes('HTTPS_HOST_PARENT'));
 assert.ok(managedWebdeckConfig({...env,LIFEOS_WEBDECK_PARENT_ORIGIN:'https://deck.webdeck.test:3444',WEBDECK_EMBED_PARENT_ORIGIN:'https://deck.webdeck.test:3444'},3000).missing.includes('HTTPS_HOST_PARENT'));
 assert.equal(typeof c.childEnv?.LIFEOS_PLUGIN_HOME,'string');
 assert.ok(managedWebdeckConfig({...env,WEBDECK_ORIGIN:'https://evil.invalid:3443'},3000).missing.length);
 const issues=await checkWebdeckFiles(env,'/nonexistent-lifeos-fixture');assert.ok(issues.includes('DEPENDENCY_pg'));assert.ok(issues.includes('WEBDECK_UI_BUILD'));assert.ok(issues.includes('WEBDECK_DATABASE_URL_INVALID'));
 const controller=await createWebdeckController({},3000);
 try{const base='http://127.0.0.1:'+controller.env.LIFEOS_WEBDECK_CONTROL_PORT;const headers={Authorization:'Bearer '+controller.env.LIFEOS_WEBDECK_CONTROL_TOKEN};
 assert.equal((await fetch(base+'/status')).status,403);
 assert.equal((await fetch(base+'/anything',{headers})).status,404);
 const started=await fetch(base+'/start',{method:'POST',headers});assert.equal((await started.json()).state,'unmanaged');
 }finally{controller.close();}
});
