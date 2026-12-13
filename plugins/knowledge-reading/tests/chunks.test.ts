import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,rm,readFile,writeFile,stat,symlink,readdir,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {planChunks,makePlan,chunkKey,fingerprintPcm,fingerprintModel,CORE_SAMPLES,PAD_SAMPLES,MAX_SAMPLES,type Identity} from '../server/chunks/plan.ts';
import {initializeChunkLedger,storeVerifiedChunk,loadVerifiedChunk,inspectChunkLedger} from '../server/chunks/cache.ts';

const id:Identity={pcmSha256:'a'.repeat(64),modelSha256:'b'.repeat(64),samples:2*CORE_SAMPLES+1,
 track:0,language:'auto',preprocessVersion:'pcm-v1',engineVersion:'1.9.2',decodeOptions:['-l','auto','-t','4']};
const cue=[{startMs:0,endMs:1000,text:'逐字稿'}];
async function setup(t:import('node:test').TestContext){
 const dir=await mkdtemp(join(tmpdir(),'lifeos-chunks-'));
 t.after(()=>rm(dir,{recursive:true,force:true}));
 return dir;
}
test('chunk cores cover PCM exactly, with two seconds total adjacent overlap and bounded tail',()=>{
 for(const count of [1,CORE_SAMPLES-1,CORE_SAMPLES,CORE_SAMPLES+1,2*CORE_SAMPLES,MAX_SAMPLES]){
  const rows=planChunks(count);
  assert.equal(rows[0].start,0);assert.equal(rows.at(-1)?.end,count);
  assert.equal(rows.reduce((sum,r)=>sum+r.coreEnd-r.coreStart,0),count);
  for(let i=0;i<rows.length;i++){
   const r=rows[i];assert.ok(r.start<=r.coreStart&&r.coreStart<r.coreEnd&&r.coreEnd<=r.end);
   assert.ok(r.end-r.start<=CORE_SAMPLES+2*PAD_SAMPLES);
   if(i){const prev=rows[i-1];assert.equal(prev.coreEnd,r.coreStart);
    assert.equal(prev.end-r.start,Math.min(count-r.coreStart,PAD_SAMPLES)+PAD_SAMPLES);}
  }
 }
 assert.equal(planChunks(MAX_SAMPLES).length,18);
 for(const invalid of [0,-1,1.5,NaN,MAX_SAMPLES+1])assert.throws(()=>planChunks(invalid),/sample count/);
});
test('PCM and model hashes depend on content, not stream boundaries; reject truncated or excess bytes',async()=>{
 const bytes=Buffer.from([1,2,3,4,5,6]),sha=createHash('sha256').update(bytes).digest('hex');
 assert.equal(await fingerprintPcm([bytes],3),sha);
 assert.equal(await fingerprintPcm([bytes.subarray(0,1),bytes.subarray(1)],3),sha);
 assert.equal(await fingerprintModel([bytes]),sha);
 assert.notEqual(await fingerprintPcm([Buffer.alloc(6)],3),sha);
 await assert.rejects(fingerprintPcm([bytes],2),/length mismatch/);
 await assert.rejects(fingerprintPcm([bytes],4),/length mismatch/);
 await assert.rejects(fingerprintModel([]),/empty model/);
});
test('all semantic identity changes invalidate cache; index and range are bound',()=>{
 const plan=makePlan(id);
 assert.equal(makePlan({...id,decodeOptions:[...id.decodeOptions]}).key,plan.key);
 for(const delta of [{pcmSha256:'c'.repeat(64)},{modelSha256:'d'.repeat(64)},{track:1},
  {samples:id.samples-1},{language:'zh'},{preprocessVersion:'pcm-v2'},{engineVersion:'2.0'},
  {decodeOptions:['-l','zh']}]){
  assert.notEqual(makePlan({...id,...delta}).key,plan.key);
 }
 assert.notEqual(chunkKey(plan,0),chunkKey(plan,1));
 assert.throws(()=>chunkKey(plan,-1),/index/);
 assert.throws(()=>chunkKey({...plan,chunks:plan.chunks.slice(1)},0),/plan mismatch/);
});
test('immutable ledger reopens verified chunks, counts core samples once and rejects identity mismatch',async t=>{
 const dir=await setup(t),p=makePlan(id);
 await initializeChunkLedger(dir,p);
 await initializeChunkLedger(dir,p);
 assert.equal(await loadVerifiedChunk(dir,p,0),null);
 const saved=await storeVerifiedChunk(dir,p,0,cue);
 assert.deepEqual(await storeVerifiedChunk(dir,p,0,cue),saved);
 assert.deepEqual(await loadVerifiedChunk(dir,p,0),saved);
 await storeVerifiedChunk(dir,p,1,[]);
 assert.deepEqual(await inspectChunkLedger(dir,p),{rows:[{index:0,state:'verified'},{index:1,state:'verified'},{index:2,state:'planned'}],verifiedSamples:2*CORE_SAMPLES,totalSamples:id.samples});
 assert.deepEqual((await readdir(dir)).sort(),['plan.json',chunkKey(p,0)+'.json',chunkKey(p,1)+'.json'].sort());
 assert.equal((await stat(join(dir,chunkKey(p,0)+'.json'))).mode&0o077,0);
 await assert.rejects(initializeChunkLedger(dir,makePlan({...id,language:'zh'})),/conflict/);
 await assert.rejects(loadVerifiedChunk(dir,makePlan({...id,language:'zh'}),0),/identity mismatch/);
});
test('invalid or conflicting results never overwrite verified bytes; corrupt records fail closed',async t=>{
 const dir=await setup(t),p=makePlan(id),path=join(dir,chunkKey(p,0)+'.json');
 await initializeChunkLedger(dir,p);
 await assert.rejects(storeVerifiedChunk(dir,p,0,[{startMs:0,endMs:9999999,text:'越界'}]),/outside PCM/);
 await storeVerifiedChunk(dir,p,0,cue);
 const before=await readFile(path);
 await assert.rejects(storeVerifiedChunk(dir,p,0,[{...cue[0],text:'不同'}]),/conflict/);
 assert.deepEqual(await readFile(path),before);
 const corrupt=JSON.parse(before.toString());corrupt.segments[0].text='changed';
 await writeFile(path,JSON.stringify(corrupt));
 await assert.rejects(inspectChunkLedger(dir,p),/integrity mismatch/);
});
test('unsafe cache permissions and symbolic links are rejected without modifying targets',async t=>{
 const dir=await setup(t),p=makePlan(id);
 await chmod(dir,0o755);await assert.rejects(initializeChunkLedger(dir,p),/unsafe chunk cache directory/);
 await chmod(dir,0o700);await initializeChunkLedger(dir,p);
 const outside=join(dir,'outside');await writeFile(outside,'sentinel',{mode:0o600});
 await symlink(outside,join(dir,chunkKey(p,0)+'.json'));
 await assert.rejects(loadVerifiedChunk(dir,p,0));
 await assert.rejects(storeVerifiedChunk(dir,p,0,cue));
 assert.equal(await readFile(outside,'utf8'),'sentinel');
});
test('verified cache preserves literal nested entities on reload and identical retry',async t=>{
 const dir=await setup(t),p=makePlan(id),path=join(dir,chunkKey(p,0)+'.json');
 const segments=[{...cue[0],text:'A &amp;lt; B'}];
 await initializeChunkLedger(dir,p);
 const saved=await storeVerifiedChunk(dir,p,0,segments),before=await readFile(path);
 assert.deepEqual(await loadVerifiedChunk(dir,p,0),saved);
 assert.deepEqual(saved.segments,segments);
 assert.deepEqual(await storeVerifiedChunk(dir,p,0,segments),saved);
 assert.deepEqual(await readFile(path),before);
});
