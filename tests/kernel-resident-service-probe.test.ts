import {test} from 'node:test';
import assert from 'node:assert/strict';
import {probeMemcachedVersion} from '../src/supervisor/resident-service-probe.ts';
const image='docker.io/library/memcached@sha256:'+'a'.repeat(64),id='b'.repeat(64);
test('fixed resident probe uses a non-root bounded container-local protocol request',async()=>{
 let calls=0;
 const response=await probeMemcachedVersion(async(args,ms,max,input)=>{
  calls++;assert.deepEqual(args,['exec','-i','--user=65532:65532',id,'/bin/busybox','timeout','-s','KILL','4','/bin/busybox','nc','-w','2','127.0.0.1','11211']);
  assert.equal(ms,7000);assert.equal(max,1024);assert.equal(input?.toString('ascii'),'version\r\nquit\r\n');
  return {code:0,stdout:'VERSION 1.6.42\r\n',stderr:''};
 },image,id);
 assert.deepEqual(response,{adapter:'memcached-version-v1',version:'1.6.42'});assert.equal(calls,1);
 await assert.rejects(probeMemcachedVersion(async()=>assert.fail(),image,'--privileged'),/identity/);
 await assert.rejects(probeMemcachedVersion(async()=>assert.fail(),'docker.io/library/busybox@sha256:'+'a'.repeat(64),id),/no approved fixed probe/);
});
test('resident probe refuses extra protocol data, errors and malformed versions',async()=>{
 for(const reply of [{code:1,stdout:'VERSION 1.6.42\r\n',stderr:''},{code:0,stdout:'VERSION 1.6.42\r\nEND\r\n',stderr:''},{code:0,stdout:'VERSION <script>\r\n',stderr:''},{code:0,stdout:'VERSION 1.6.42\r\n',stderr:'unexpected'}]){
  await assert.rejects(probeMemcachedVersion(async()=>reply,image,id),/probe failed|invalid service protocol/);
 }
});
