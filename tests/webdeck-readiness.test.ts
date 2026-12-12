import test from 'node:test';
import assert from 'node:assert/strict';
import {probeWebdeck} from '../src/modules/webdeck-readiness.ts';

const origin='https://localhost:3443', mode='native-host', entry={mode,parent:origin};
const signal=new AbortController().signal;
test('no host request if deployment is missing, untrusted, denied or on a different origin',async()=>{
 for(const [body,status,expected] of [
  [{mode:'configuration-required'},200,'missing'],
  [{mode,parent:'https://u:p@localhost:3443'},200,'missing'],
  [{mode,parent:'https://other.invalid'},200,'mismatch'],
  [{},403,'denied'],[{},503,'unavailable'],[{},200,'unavailable'],
 ] as const){
  const calls:string[]=[];
  const result=await probeWebdeck(origin,signal,async url=>{calls.push(String(url));return Response.json(body,{status});});
  assert.equal(result,expected);
  assert.deepEqual(calls,['/api/webdeck/entry']);
 }
});
test('only successful same-origin native host response opens the workspace',async()=>{
 for(const [response,expected] of [[Response.json({mode}),'ready'],[Response.json({mode:'other'}),'offline'],[Response.json({mode},{status:503}),'offline'],[new Response('html'),'offline'],[null,'offline']] as const){
  const calls:string[]=[];
  const result=await probeWebdeck(origin,signal,async (url,options)=>{
   calls.push(String(url));
   assert.equal(options?.mode,'same-origin');assert.equal(options?.redirect,'error');assert.equal(options?.signal,signal);
   if(calls.length===1)return Response.json(entry);
   if(!response)throw new Error('timeout');
   return response;
  });
  assert.equal(result,expected);
  assert.deepEqual(calls,['/api/webdeck/entry','/api/webdeck/native-status']);
 }
});
