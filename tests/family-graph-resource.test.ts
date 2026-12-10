import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {encodeFamily} from '../plugins/family-graph/src/archive.ts';
import {createFamilyResourceService,FamilyResourceError,type FamilyResourcePort} from '../plugins/family-graph/src/resource-port.ts';
const f=parseFamily({focus:'a',people:[{id:'a',name:'虚构甲',sex:'male'}],links:[]});
const rename=(name:string)=>[{op:'update-person',person:{id:'a',name,sex:'male'}}];
function fixture(resourceId='fixture-family',incarnation='install-1'){
 let version=0,archive=encodeFamily(f),enabled=true,writes=0;
 const port:FamilyResourcePort={
  binding:{resourceId,incarnation},
  async read(){return {version:'fixture:'+version,archive:Buffer.from(archive)};},
  async compareAndSwap(expected,next){
   if(!enabled)return {status:'unavailable'};
   if(expected!=='fixture:'+version)return {status:'conflict'};
   archive=Buffer.from(next);version++;writes++;
   return {status:'written',version:'fixture:'+version};
  }
 };
 return {port,service:createFamilyResourceService(port),disable(){enabled=false;},writes:()=>writes};
}
const code=(c:FamilyResourceError['code'])=>(e:unknown)=>e instanceof FamilyResourceError&&e.code===c;
test('resource preview is read-only, commit binds candidate and version',async()=>{
 const x=fixture(),r=await x.service.read(),p=await x.service.preview(r.version,rename('虚构乙'));
 assert.equal(x.writes(),0);assert.equal(p.changed,true);
 await assert.rejects(x.service.commit(r.version,rename('虚构丙'),p.candidateDigest),code('preview-mismatch'));
 const result=await x.service.commit(r.version,rename('虚构乙'),p.candidateDigest);
 assert.equal(result.status,'written');assert.equal(x.writes(),1);
 assert.equal((await x.service.read()).family.people[0].name,'虚构乙');
 await assert.rejects(x.service.commit(r.version,rename('虚构乙'),p.candidateDigest),code('conflict'));
});
test('two concurrent commits allow only one fixture CAS write',async()=>{
 const x=fixture(),r=await x.service.read(),a=rename('虚构乙'),b=rename('虚构丙');
 const [pa,pb]=await Promise.all([x.service.preview(r.version,a),x.service.preview(r.version,b)]);
 const outcomes=await Promise.allSettled([x.service.commit(r.version,a,pa.candidateDigest),x.service.commit(r.version,b,pb.candidateDigest)]);
 assert.equal(outcomes.filter(o=>o.status==='fulfilled').length,1);
 const failure=outcomes.find(o=>o.status==='rejected');
 assert.ok(failure?.status==='rejected'&&code('conflict')(failure.reason));assert.equal(x.writes(),1);
});
test('host lifecycle refusal leaves archive unchanged; no-op never writes',async()=>{
 const x=fixture(),r=await x.service.read(),p=await x.service.preview(r.version,rename('虚构乙'));
 x.disable();await assert.rejects(x.service.commit(r.version,rename('虚构乙'),p.candidateDigest),code('unavailable'));
 const same=await x.service.preview(r.version,rename('虚构甲'));
 assert.deepEqual(await x.service.commit(r.version,rename('虚构甲'),same.candidateDigest),{status:'unchanged',version:r.version});
 assert.equal(x.writes(),0);assert.equal((await x.service.read()).family.people[0].name,'虚构甲');
});
test('corrupt archive and invalid version fail before any write',async()=>{
 let calls=0;
 const port:FamilyResourcePort={binding:{resourceId:'fixture-family',incarnation:'install-1'},async read(){return {version:'v1',archive:Buffer.from('{broken')};},async compareAndSwap(){calls++;return {status:'written',version:'v2'};}};
 const service=createFamilyResourceService(port);
 await assert.rejects(service.preview('v1',rename('新名')));
 await assert.rejects(service.preview('',rename('新名')));
 assert.equal(calls,0);
});

test('preview digest is scoped to resource, incarnation and opaque version',async()=>{
 const a=fixture('family-a'),b=fixture('family-b'),reinstalled=fixture('family-a','install-2');
 const patch=rename('虚构乙'),v=(await a.service.read()).version,p=await a.service.preview(v,patch);
 await assert.rejects(b.service.commit(v,patch,p.candidateDigest),code('preview-mismatch'));
 await assert.rejects(reinstalled.service.commit(v,patch,p.candidateDigest),code('preview-mismatch'));
 assert.equal(b.writes()+reinstalled.writes(),0);
 const r=await a.service.commit(v,patch,p.candidateDigest);
 const newPreview=await a.service.preview(r.version,patch);
 assert.notEqual(newPreview.candidateDigest,p.candidateDigest);
});
test('strict resource archive rejects legacy, extra fields and invalid UTF-8',async()=>{
 let writes=0;
 const canonical=encodeFamily(f);
 const extra=JSON.parse(canonical.toString('utf8'));extra.family.people[0].ignored='must reject';
 const bad=Buffer.from(canonical);const i=bad.indexOf(Buffer.from('虚构甲'));assert.ok(i>=0);bad[i]=255;
 for(const archive of [Buffer.from(JSON.stringify(f)),Buffer.from(JSON.stringify(extra)),bad]){
  const service=createFamilyResourceService({binding:{resourceId:'fixture-family',incarnation:'install-1'},async read(){return {version:'v1',archive};},async compareAndSwap(){writes++;return {status:'written',version:'v2'};}});
  await assert.rejects(service.read(),code('invalid-host-response'));
 }
 assert.equal(writes,0);
});
test('uncertain host outcome is not reported as safe failure or retried',async()=>{
 for(const mode of ['throw','same-version','invalid-response']){
  let calls=0,archive=encodeFamily(f);
  const service=createFamilyResourceService({binding:{resourceId:'fixture-family',incarnation:'install-1'},async read(){return {version:'v1',archive:Buffer.from(archive)};},async compareAndSwap(_expected,next){calls++;archive=Buffer.from(next);if(mode==='throw')throw Error('connection lost after commit');if(mode==='same-version')return {status:'written',version:'v1'};return {status:'unexpected'} as never;}});
  const patch=rename('虚构乙'),p=await service.preview('v1',patch);
  await assert.rejects(service.commit('v1',patch,p.candidateDigest),code('outcome-unknown'));assert.equal(calls,1);
 }
});
test('rebound host port refuses further operations',async()=>{
 const x=fixture(),r=await x.service.read(),patch=rename('虚构乙'),p=await x.service.preview(r.version,patch);
 x.port.binding.incarnation='install-2';
 await assert.rejects(x.service.commit(r.version,patch,p.candidateDigest),code('unavailable'));
 assert.equal(x.writes(),0);
});
