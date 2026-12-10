import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLocalRequest, readBoundedBody, parseDecision, RequestError } from '../src/supervisor/web-policy.ts';
const local=new Headers({host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'});
test('web plugin requests require loopback host and matching mutation origin',()=>{
 assert.doesNotThrow(()=>checkLocalRequest(local,true));
 for(const h of [{host:'evil.example',origin:'http://evil.example'},{host:'127.0.0.1:3000',origin:'https://evil.example'},{host:'localhost:3000'},{host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000','sec-fetch-site':'cross-site'}])assert.throws(()=>checkLocalRequest(new Headers(h as Record<string,string>),true),RequestError);
 assert.throws(()=>checkLocalRequest(new Headers({host:'evil.example'}),false),RequestError);
 assert.doesNotThrow(()=>checkLocalRequest(new Headers({host:'localhost:3000'}),false));
});
test('bounded package body accepts exact byte limit',async()=>{
 const req=new Request('http://localhost',{method:'POST',headers:{'content-type':'application/octet-stream'},body:'1234'});
 assert.equal((await readBoundedBody(req,4,'application/octet-stream')).toString(),'1234');
});
test('bounded body rejects invalid type, declared length and actual overrun',async()=>{
 for(const [headers,body,status] of [[{'content-type':'text/plain'},'1',415],[{'content-type':'application/octet-stream','content-length':'9'},'1',413],[{'content-type':'application/octet-stream'},'12345',413]] as const){
  const req=new Request('http://localhost',{method:'POST',headers,body});
  await assert.rejects(readBoundedBody(req,4,'application/octet-stream'),e=>e instanceof RequestError&&e.status===status);
 }
});
test('uninstall decision enforces explicit data choice and exact purge ID',()=>{
 const base={id:'demo.notes',token:'a'.repeat(64)};
 const parse=(v:unknown)=>parseDecision(Buffer.from(JSON.stringify(v)));
 assert.equal(parse({...base,data:'keep'}).data,'keep');
 assert.equal(parse({...base,data:'purge',confirmPurge:base.id}).confirmPurge,base.id);
 for(const v of [base,{...base,data:'purge'},{...base,data:'purge',confirmPurge:'wrong'},{...base,data:'keep',extra:true},{...base,id:'../x',data:'keep'}])assert.throws(()=>parse(v),RequestError);
});
