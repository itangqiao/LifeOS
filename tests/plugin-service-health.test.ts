import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,symlink,rm,mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkStaticHealth,storeIdentity,STATIC_ORIGIN,HEALTH_MARKER } from '../src/supervisor/service-health.ts';
const expected='a'.repeat(64);
test('health requires service marker and same store identity',async()=>{
 const fetcher:typeof fetch=async (url,init)=>{
  assert.equal(url,STATIC_ORIGIN+'/health');assert.equal(init?.redirect,'error');assert.ok(init?.signal);
  return new Response('ready',{headers:{'x-lifeos-service':HEALTH_MARKER,'x-lifeos-store':expected}});
 };
 const health=await checkStaticHealth(expected,fetcher);assert.equal(health.state,'ready');assert.ok(Date.parse(health.checkedAt));
});
test('foreign service or different store is reported as mismatch',async()=>{
 const cases:HeadersInit[]=[{}, {'x-lifeos-service':HEALTH_MARKER,'x-lifeos-store':'wrong'}];
 for(const headers of cases){
  const h=await checkStaticHealth(expected,async()=>new Response('ready',{headers}));assert.equal(h.state,'mismatch');
 }
});
test('connection failure, redirect and unsuccessful response are unavailable',async()=>{
 assert.equal((await checkStaticHealth(expected,async()=>{throw Error('connection refused');})).state,'unavailable');
 assert.equal((await checkStaticHealth(expected,async()=>new Response(null,{status:503}))).state,'unavailable');
 assert.equal((await checkStaticHealth(expected,async()=>new Response(null,{status:302}))).state,'unavailable');
});
test('store identity canonicalizes ancestor aliases and distinguishes stores',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-health-'));try{
  const a=join(root,'a'),b=join(root,'b'),alias=join(root,'alias');
  await mkdir(a);await mkdir(b);await symlink(a,alias);
  assert.equal(await storeIdentity(a),await storeIdentity(alias));assert.notEqual(await storeIdentity(a),await storeIdentity(b));
 }finally{await rm(root,{recursive:true,force:true});}
});
