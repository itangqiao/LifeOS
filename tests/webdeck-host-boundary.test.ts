import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createWebDeckHandler} from '../plugins/webdeck/server/http.mjs';

const origin='https://deck.webdeck.test:3443';
const parent='https://lifeos.webdeck.test:3444';
async function invoke(handler:ReturnType<typeof createWebDeckHandler>,method:string,path:string,body:Iterable<Buffer>=[]){
 const req=Object.assign(Readable.from(body),{method,url:path,socket:{encrypted:true,remoteAddress:'127.0.0.1'},headers:{host:new URL(origin).host,origin,'content-type':'application/json'}});
 let status=0,output='';
 const res={headersSent:false,setHeader(){},removeHeader(){},writeHead(code:number){status=code;this.headersSent=true;},end(value:unknown){output=String(value??'');},destroy(){throw Error('unexpected response destruction');}};
 await handler(req as never,res as never);
 return {status,body:JSON.parse(output)};
}
test('host-owned HTTP handler rejects disable before auth dispatch and after session resolution',async()=>{
 let enabled=true,authCalls=0,dbCalls=0;
 const handler=createWebDeckHandler({
  baseURL:origin,embedParentOrigin:parent,hostActivation:async()=>enabled,assets:new Map(),
  auth:{handler:async()=>{authCalls++;throw Error('unexpected auth dispatch');},api:{getSession:async()=>{enabled=false;return {user:{id:'owner'}};}}},
  db:{connect:async()=>{dbCalls++;throw Error('unexpected database access');}}
 });
 const root=await invoke(handler,'GET','/');assert.equal(root.status,403);assert.equal(root.body.error,'lifeos_host_required');
 const read=await invoke(handler,'GET','/api/webdeck/workspace');assert.equal(read.status,403);assert.equal(read.body.error,'plugin_inactive');
 enabled=true;
 function* body(){enabled=false;yield Buffer.from('{}');}
 const login=await invoke(handler,'POST','/api/auth/sign-in/email',body());assert.equal(login.status,403);assert.equal(login.body.error,'plugin_inactive');
 assert.equal(authCalls,0);assert.equal(dbCalls,0);
});
