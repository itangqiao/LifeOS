import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {getMigrations} from 'better-auth/db/migration';
import {authInstance,createAuthOptions,createPool,checkRuntime,repositoryDatabase} from './auth.mjs';
import {createWebDeckHandler} from './http.mjs';
const env=process.env;
const admin=createPool(env.WEBDECK_ADMIN_DATABASE_URL,true),authPool=createPool(env.WEBDECK_AUTH_DATABASE_URL,true),business=createPool(env.WEBDECK_DATABASE_URL);
let handler;const server=createServer({key:await readFile(env.WEBDECK_TLS_KEY),cert:await readFile(env.WEBDECK_TLS_CERT)},(req,res)=>handler(req,res));
await new Promise(r=>server.listen(0,'127.0.0.1',r));const baseURL='https://127.0.0.1:'+server.address().port,secret='webdeck-isolated-fixture-only-0123456789abcdef';
const password='fixture-Long-password-2026';
const emails=['first@example.invalid','second@example.invalid'];
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const workspace=name=>({boards:[{id:id(1),name,position:0}],folders:[],bookmarks:[{id:id(2),boardId:id(1),folderId:null,title:'Example',url:'https://example.invalid/',position:0}]});
try{
 // Exercise the actual operator CLI separately, never expose bootstrap over HTTP.
 const provisionEnv={...env,WEBDECK_ORIGIN:baseURL,WEBDECK_AUTH_SECRET:secret};
 for(const [mode,input] of [['migrate',undefined],...emails.map((email,i)=>['create-user',JSON.stringify({email,name:'Fixture '+i,password})])]){
  const result=spawnSync(process.execPath,['--experimental-strip-types',new URL('./provision.mjs',import.meta.url).pathname,mode],{env:provisionEnv,input,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);console.log(result.stdout.trim());
 }
 // Real read-only preflight after fixture provisioning; do not hand the operator admin URL to it.
 const preflightEnv={...env,WEBDECK_ORIGIN:baseURL,LIFEOS_WEBDECK_ORIGIN:baseURL,LIFEOS_WEBDECK_MANAGED:'1',LIFEOS_WEBDECK_PARENT_ORIGIN:'https://lifeos.webdeck.test:3444',WEBDECK_EMBED_PARENT_ORIGIN:'https://lifeos.webdeck.test:3444',WEBDECK_AUTH_SECRET:secret};
 delete preflightEnv.WEBDECK_ADMIN_DATABASE_URL;
 const preflight=spawnSync(process.execPath,['--experimental-strip-types',new URL('./check-deployment.mjs',import.meta.url).pathname],{env:preflightEnv,encoding:'utf8',timeout:15000});
 assert.equal(preflight.status,0,preflight.stderr);assert.match(preflight.stdout,/deployment preflight passed/);console.log(preflight.stdout.trim());
 const invalid=spawnSync(process.execPath,['--experimental-strip-types',new URL('./check-deployment.mjs',import.meta.url).pathname],{env:{...preflightEnv,WEBDECK_TLS_CERT:'/nonexistent-webdeck-fixture.pem'},encoding:'utf8',timeout:15000});
 assert.equal(invalid.status,1);assert.match(invalid.stderr,/WEBDECK_TLS_CERT_UNREADABLE/);assert.ok(!invalid.stderr.includes(password));
 const mismatchOrigin='https://mismatch.invalid:'+server.address().port;
 const mismatch=spawnSync(process.execPath,['--experimental-strip-types',new URL('./check-deployment.mjs',import.meta.url).pathname],{env:{...preflightEnv,WEBDECK_ORIGIN:mismatchOrigin,LIFEOS_WEBDECK_ORIGIN:mismatchOrigin},encoding:'utf8',timeout:15000});
 assert.equal(mismatch.status,1);assert.match(mismatch.stderr,/blocked at certificate/);
 console.log('Read-only deployment preflight, missing certificate and mismatched hostname rejection passed');
 await checkRuntime(authPool,'webdeck_auth_runtime');await checkRuntime(business,'webdeck_runtime');
 await assert.rejects(authPool.query('SELECT * FROM webdeck.workspace'),e=>e.code==='42501');
 await assert.rejects(business.query('SELECT * FROM webdeck_auth."user"'),e=>e.code==='42501');
 const auth=authInstance({baseURL,secret,database:authPool});
 handler=createWebDeckHandler({baseURL,auth,db:repositoryDatabase(business)});
 const get=(path,cookie,extra={})=>fetch(baseURL+path,{headers:{...(cookie?{Cookie:cookie}:{}),...extra}});
 const post=(path,data,cookie,extra={})=>fetch(baseURL+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:baseURL,...(cookie?{Cookie:cookie}:{}),...extra},body:JSON.stringify(data)});
 const signIn=async email=>{const r=await post('/api/auth/sign-in/email',{email,password});assert.equal(r.status,200,await r.clone().text());const cookies=r.headers.getSetCookie();assert.ok(cookies.some(c=>/HttpOnly/i.test(c)&&/Secure/i.test(c)&&/SameSite=Lax/i.test(c)));return cookies.map(c=>c.split(';')[0]).join('; ');};
 assert.equal((await get('/api/webdeck/workspace')).status,401);
 assert.equal((await post('/api/auth/sign-up/email',{email:'third@example.invalid',name:'Third',password})).status,404);
 assert.equal((await post('/api/auth/sign-in/email',{email:emails[0],password:'wrong-password'})).status,401);
 const a=await signIn(emails[0]),b=await signIn(emails[0]);assert.notEqual(a,b);
 // Better Auth v1.7.30 default sign-in special rule is 3 requests/10 seconds.
 const limited=await post('/api/auth/sign-in/email',{email:emails[1],password});assert.equal(limited.status,429);
 const retryAfter=Number(limited.headers.get('retry-after'));assert.ok(Number.isFinite(retryAfter)&&retryAfter>=0&&retryAfter<=10);
 console.log('Default sign-in rate limit verified; waiting for actual window to expire');
 await new Promise(resolve=>setTimeout(resolve,11000));
 const other=await signIn(emails[1]);
 assert.equal((await get('/api/webdeck/workspace',a+'invalid')).status,401);
 const first=await get('/api/webdeck/workspace',a);assert.equal(first.status,200);assert.equal(first.headers.get('etag'),'"wd-0"');assert.equal((await first.json()).revision,0);
 const change=(op,base,name)=>({operationId:id(op),baseRevision:base,workspace:workspace(name)});
 const save=(cookie,op,base,name,extra={})=>post('/api/webdeck/mutations',change(op,base,name),cookie,{'If-Match':'"wd-'+base+'"',...extra});
 assert.equal((await save(a,10,0,'Home',{Origin:'https://evil.invalid'})).status,403);
 assert.equal((await save(a,10,0,'Home',{'If-Match':'"wd-99"'})).status,412);
 assert.equal((await post('/api/webdeck/mutations',{...change(10,0,'Home'),ownerId:id(99)},a,{'If-Match':'"wd-0"'})).status,422);
 assert.equal((await save(a,10,0,'Home')).status,200);
 assert.equal((await (await get('/api/webdeck/workspace',b)).json()).workspace.boards[0].name,'Home');
 assert.equal((await get('/api/webdeck/workspace',b,{'If-None-Match':'"wd-1"'})).status,304);
 const conflict=await Promise.all([save(a,11,1,'Laptop'),save(b,12,1,'Desktop')]);assert.deepEqual(conflict.map(r=>r.status).sort(),[200,409]);
 const same=await save(b,10,0,'Home');assert.equal(same.status,200);assert.equal((await same.json()).status,'replayed');
 assert.equal((await save(b,10,0,'Changed')).status,409);
 assert.deepEqual((await (await get('/api/webdeck/workspace',other)).json()).workspace.boards,[]);
 assert.equal((await get('/api/webdeck/workspace',a,{Origin:'https://evil.invalid'})).status,403);
 assert.equal((await post('/api/auth/sign-out',{},a)).status,200);
 assert.equal((await get('/api/webdeck/workspace',a)).status,401);
 assert.equal((await get('/api/webdeck/workspace',b)).status,200);
 console.log('Actual HTTPS Better Auth sign-in, secure cookies, independent sessions, two clients, ETag, CAS, idempotency, owner isolation, CSRF, revoked session and denied signup passed');
 // Native host transport candidate: reuse the same PG accounts and workspace,
 // issue a new host-only cookie, reject old isolated cookies and same-site siblings.
 const prior=await (await get('/api/webdeck/workspace',b)).json();let active=true;
 const nativeAuth=authInstance({baseURL,secret,database:authPool,nativeHost:true});
 handler=createWebDeckHandler({baseURL,auth:nativeAuth,db:repositoryDatabase(business),nativeHost:true,hostActivation:async()=>active});
 assert.equal((await get('/api/webdeck/workspace',b)).status,401);
 assert.equal((await post('/api/auth/sign-in/email',{email:emails[0],password})).status,404);
 assert.equal((await post('/api/webdeck/auth/sign-up/email',{email:emails[0],password})).status,404);
 assert.equal((await post('/api/webdeck/auth/sign-in/email',{email:emails[0],password},undefined,{'Sec-Fetch-Site':'same-site'})).status,403);
 const login=await post('/api/webdeck/auth/sign-in/email',{email:emails[0],password});assert.equal(login.status,200,await login.clone().text());
 const nativeCookies=login.headers.getSetCookie();assert.ok(nativeCookies.some(c=>/lifeos-webdeck/.test(c)&&/HttpOnly/i.test(c)&&/Secure/i.test(c)&&/SameSite=Lax/i.test(c)&&!/(?:^|;\s*)Domain=/i.test(c)));
 const nativeCookie=nativeCookies.map(c=>c.split(';')[0]).join('; ');
 assert.deepEqual(await (await get('/api/webdeck/workspace',nativeCookie)).json(),prior);
 assert.equal((await get('/api/webdeck/workspace',nativeCookie,{'Sec-Fetch-Site':'same-site'})).status,403);
 assert.equal((await save(nativeCookie,99,prior.revision,'Rejected',{Origin:'https://evil.invalid'})).status,403);
 active=false;assert.equal((await get('/api/webdeck/workspace',nativeCookie)).status,403);
 active=true;assert.equal((await post('/api/webdeck/auth/sign-out',{},nativeCookie)).status,200);assert.equal((await get('/api/webdeck/workspace',nativeCookie)).status,401);
 console.log('Native host HTTPS candidate: existing account/workspace preserved, new host-only cookie, old cookie rejected, same-site/CSRF/disable/revoke denied');
}finally{await new Promise(r=>server.close(r));await Promise.allSettled([admin.end(),authPool.end(),business.end()]);}
