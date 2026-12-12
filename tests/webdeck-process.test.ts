import test from 'node:test';
import assert from 'node:assert/strict';
import {createWebdeckControlServer} from '../src/supervisor/webdeck-control-server.mjs';
import {nativeConfigIssues} from '../plugins/webdeck/server/native-runtime.mjs';
test('native runtime requires dedicated roles and private control authorization',async()=>{
 assert.ok(nativeConfigIssues({}).includes('WEBDECK_DATABASE_URL_INVALID'));
 const env={WEBDECK_DATABASE_URL:'postgresql://webdeck_runtime:fixture@127.0.0.1/webdeck',WEBDECK_AUTH_DATABASE_URL:'postgresql://webdeck_auth_runtime:fixture@127.0.0.1/webdeck',WEBDECK_AUTH_SECRET:'x'.repeat(32)};
 assert.deepEqual(nativeConfigIssues(env),[]);
 assert.ok(nativeConfigIssues({...env,WEBDECK_DATABASE_URL:'postgresql://postgres:fixture@127.0.0.1/webdeck'}).includes('WEBDECK_DATABASE_URL_INVALID'));
 let starts=0,stops=0;
 const controller=await createWebdeckControlServer({snapshot:()=>({state:'stopped'}),start:()=>{starts++;},stop:()=>{stops++;}});
 try{const base='http://127.0.0.1:'+controller.env.LIFEOS_WEBDECK_CONTROL_PORT,headers={Authorization:'Bearer '+controller.env.LIFEOS_WEBDECK_CONTROL_TOKEN};
 assert.equal((await fetch(base+'/status')).status,403);
 assert.equal((await fetch(base+'/anything',{headers})).status,404);
 assert.equal((await fetch(base+'/start',{method:'POST',headers,body:'bad'})).status,400);
 assert.equal(starts,0);
 assert.equal((await fetch(base+'/start',{method:'POST',headers})).status,200);assert.equal(starts,1);
 assert.equal((await fetch(base+'/stop',{method:'POST',headers})).status,200);assert.equal(stops,1);
 }finally{controller.close();}
});
