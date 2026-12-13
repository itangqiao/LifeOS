import test from 'node:test';
import assert from 'node:assert/strict';
import type {NextRequest} from 'next/server';
import {bindPluginJson,pluginHttp} from '../src/server/http/plugin-dispatch.ts';

const request=(method:string)=>new Request('http://localhost/',{method}) as NextRequest;

test('fixed plugin HTTP methods reject mismatches before loading a handler',async()=>{
  assert.deepEqual(Object.keys(pluginHttp.notes),['GET','POST']);
  assert.deepEqual(Object.keys(pluginHttp.transcribe),['GET','POST']);
  assert.deepEqual(Object.keys(pluginHttp.task),['GET','DELETE','POST']);
  const read=bindPluginJson('GET',async()=>()=>Promise.resolve(Response.json({ok:true})));
  assert.equal((await read(request('HEAD'))).status,200);
  assert.equal((await pluginHttp.notes.POST(request('GET'))).status,405);
});

test('dispatch preserves request, route context, JSON and status without forwarding plugin headers',async()=>{
  for(const status of [202,409]){
    const req=request('POST'),ctx={params:Promise.resolve({id:'fixture'})};
    const write=bindPluginJson('POST',async()=>async(r,c:typeof ctx)=>{
      assert.equal(r,req);
      assert.equal(c,ctx);
      return Response.json({status},{status,headers:{Location:'/other','Set-Cookie':'ignore=true','x-middleware-rewrite':'/other'}});
    });
    const response=await write(req,ctx);
    assert.equal(response.status,status);
    assert.deepEqual(await response.json(),{status});
    assert.deepEqual([...response.headers.keys()],['cache-control','content-type','x-content-type-options']);
    assert.equal(response.headers.get('cache-control'),'no-store');
  }
});

test('dispatch refuses redirects and non-JSON results',async()=>{
  for(const response of [Response.json({},{status:302,headers:{Location:'/other'}}),new Response('plain')]){
    const read=bindPluginJson('GET',async()=>async()=>response);
    const result=await read(request('GET'));
    assert.equal(result.status,502);
    assert.equal(result.headers.has('location'),false);
  }
});
