import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseRouteEvidence,readRouteEvidence,compareRoutes,captureRouteEvidence } from '../plugins/network-diagnostics/src/reverse-evidence.ts';
import type { NetworkReport } from '../plugins/network-diagnostics/src/diagnostics.ts';
import type { TraceEvidence } from '../plugins/network-diagnostics/src/route-trace.ts';
const timestamp='2026-12-10T16:00:00.000Z';
const trace=(target:string,checkedAt=timestamp):TraceEvidence=>({tool:'mtr',family:4,target,checkedAt,result:{status:'ok',elapsedMs:1,value:{destination:'replied',hops:[{ttl:1,ip:target,sent:3,loss:0,averageMs:12,bestMs:10,worstMs:14,stdevMs:2}]}}});
const raw={schema:1,source:'8.8.8.8',target:'1.1.1.1',family:4,sourceOnInterface:false,trace:trace('1.1.1.1')};
const report=(forward=trace('8.8.8.8'))=>({interfaces:[],traces:[forward]} as unknown as NetworkReport);
test('route evidence validates version, endpoints, time and bounded metrics; drops unknown fields',()=>{
 const e=parseRouteEvidence({...raw,private:'secret'});assert.equal(e.source,'8.8.8.8');assert.doesNotMatch(JSON.stringify(e),/secret/);
 for(const value of [{...raw,schema:2},{...raw,source:'10.0.0.1'},{...raw,trace:trace('8.8.8.8')},{...raw,trace:trace('1.1.1.1','2026-02-30T00:00:00.000Z')},{...raw,target:raw.source}])assert.throws(()=>parseRouteEvidence(value));
 const bad=structuredClone(raw);if(bad.trace.result.status==='ok')bad.trace.result.value.hops[0].loss=101;
 assert.throws(()=>parseRouteEvidence(bad));
});
test('comparison matches declared reciprocal endpoints and time, not authenticity',()=>{
 const e=parseRouteEvidence(raw),c=compareRoutes(report(),'1.1.1.1',e)[0];
 assert.equal(c.status,'matched');assert.equal(c.localSourceEvidence,'declared');assert.equal(c.forwardTargetRtt,12);assert.equal(c.reverseTargetRtt,12);
 assert.equal(compareRoutes(report(),'9.9.9.9',e)[0].status,'endpoint-mismatch');
 assert.equal(compareRoutes(report(trace('8.8.8.8','2026-12-10T16:16:00.000Z')),'1.1.1.1',e)[0].status,'time-mismatch');
 assert.equal(compareRoutes(report({...trace('8.8.8.8'),tool:'nexttrace'}),'1.1.1.1',e)[0].status,'tool-mismatch');
 const failed:TraceEvidence={...trace('8.8.8.8'),result:{status:'unavailable',reason:'ENOENT',elapsedMs:0}};
 assert.equal(compareRoutes(report(failed),'1.1.1.1',e)[0].status,'measurement-incomplete');
 assert.equal(compareRoutes(report(failed),'1.1.1.1',e)[0].forwardTargetRtt,null);
});
test('capture performs one explicit trace and records interface observation',async()=>{
 let calls=0;const e=await captureRouteEvidence('mtr','8.8.8.8','1.1.1.1',4,async(tool,family,_measure,target)=>{calls++;assert.equal(tool,'mtr');assert.equal(family,4);assert.equal(target,'1.1.1.1');return [trace(target!)];},()=>[{name:'eth0',address:'8.8.8.8',family:4,cidr:null,internal:false}]);
 assert.equal(calls,1);assert.equal(e.sourceOnInterface,true);
});
test('file import rejects oversized and malformed evidence',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lifeos-reverse-'));try{
  const file=join(dir,'route.json');await writeFile(file,JSON.stringify(raw));assert.equal((await readRouteEvidence(file)).target,'1.1.1.1');
  await writeFile(file,'x'.repeat(128*1024+1));await assert.rejects(readRouteEvidence(file));
  await writeFile(file,'{}');await assert.rejects(readRouteEvidence(file));
 }finally{await rm(dir,{recursive:true,force:true});}
});
