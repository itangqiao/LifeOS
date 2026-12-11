import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {encodeFamily} from '../plugins/family-graph/src/archive.ts';
import {createFamilyResourceService,FamilyResourceError,type FamilyResourcePort} from '../plugins/family-graph/src/resource-port.ts';

// Test-only model of a host transaction. No production storage, authorization,
// or plugin runtime is provided by this fixture.
const initial=encodeFamily(parseFamily({focus:'ego',people:[{id:'ego',name:'虚构成员',sex:'unknown'}],links:[]}));
const rename=(name:string)=>[{op:'update-person',person:{id:'ego',name,sex:'unknown'}}];
const isCode=(code:FamilyResourceError['code'])=>(error:unknown)=>error instanceof FamilyResourceError&&error.code===code;
function hostFixture(){
 let incarnation=1,revision=0,enabled=true,canRead=true,canWrite=true;
 let archive:Buffer=Buffer.from(initial),writes=0;
 let beforeWrite=()=>{};
 const version=()=>incarnation+':'+revision;
 function bind():FamilyResourcePort{
  const installed=incarnation;
  return {
   binding:{resourceId:'fictional-family',incarnation:String(installed)},
   async read(){
    if(!canRead||installed!==incarnation)throw new FamilyResourceError('unavailable');
    return {version:version(),archive:Buffer.from(archive)};
   },
   async compareAndSwap(expected,bytes){
    // The hook deterministically models a state change after the service
    // plans the write but before the host enters its atomic section.
    beforeWrite();
    if(installed!==incarnation||!enabled||!canRead||!canWrite)return {status:'unavailable'};
    if(expected!==version())return {status:'conflict'};
    archive=Buffer.from(bytes);revision++;writes++;
    return {status:'written',version:version()};
   }
  };
 }
 return {bind,writes:()=>writes,archive:()=>Buffer.from(archive),
  beforeWrite:(fn:()=>void)=>{beforeWrite=fn;},
  revokeRead:()=>{canRead=false;},
  revokeWrite:()=>{canWrite=false;},
  disable:()=>{enabled=false;},
  reinstall:()=>{incarnation++;revision=0;},
  externalEdit:(name:string)=>{archive=encodeFamily(parseFamily({focus:'ego',people:[{id:'ego',name,sex:'unknown'}],links:[]}));revision++;}
 };
}
test('host denies reads after read authority is revoked',async()=>{
 const host=hostFixture(),service=createFamilyResourceService(host.bind()),r=await service.read();
 host.revokeRead();
 await assert.rejects(service.read(),isCode('unavailable'));
 await assert.rejects(service.preview(r.version,rename('新名')),isCode('unavailable'));
 assert.equal(host.writes(),0);
});
test('host checks lifecycle and write authority at the actual CAS boundary',async()=>{
 for(const action of ['disable','revokeWrite','revokeRead'] as const){
  const host=hostFixture(),service=createFamilyResourceService(host.bind()),r=await service.read(),patch=rename('新名');
  const p=await service.preview(r.version,patch);
  host.beforeWrite(()=>host[action]());
  await assert.rejects(service.commit(r.version,patch,p.candidateDigest),isCode('unavailable'));
  assert.equal(host.writes(),0);assert.deepEqual(host.archive(),initial);
 }
});
test('resource incarnation changes between planning and CAS reject the old binding',async()=>{
 const host=hostFixture(),service=createFamilyResourceService(host.bind()),r=await service.read(),patch=rename('新名');
 const p=await service.preview(r.version,patch);host.beforeWrite(()=>host.reinstall());
 await assert.rejects(service.commit(r.version,patch,p.candidateDigest),isCode('unavailable'));
 await assert.rejects(service.read(),isCode('unavailable'));
 const replacement=createFamilyResourceService(host.bind());
 assert.notEqual((await replacement.read()).version,r.version);
 assert.equal(host.writes(),0);assert.deepEqual(host.archive(),initial);
});
test('intervening authoritative edit wins; stale candidate never overwrites it',async()=>{
 const host=hostFixture(),service=createFamilyResourceService(host.bind()),r=await service.read(),patch=rename('本地候选');
 const p=await service.preview(r.version,patch);host.beforeWrite(()=>host.externalEdit('其他已提交修改'));
 await assert.rejects(service.commit(r.version,patch,p.candidateDigest),isCode('conflict'));
 assert.equal((await service.read()).family.people[0].name,'其他已提交修改');
 assert.equal(host.writes(),0);
});
