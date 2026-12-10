import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,writeFile,symlink,chmod,readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseHistory,makeHistory,appendHistory,readHistory,analyzeHistory,validateProfile,type HistorySnapshot } from '../plugins/network-diagnostics/src/history.ts';
import type { NetworkReport } from '../plugins/network-diagnostics/src/diagnostics.ts';
const point={target:'www.google.com',path:'HTTP 代理',port:7890,attempted:3,successful:3,failed:0,unavailable:0,medianMs:100};
const snap=(day:number,overrides:Partial<HistorySnapshot>={}):HistorySnapshot=>({schema:1,profile:'home',checkedAt:new Date(Date.UTC(2026,0,day)).toISOString(),points:[point],egress:[],routes:[],...overrides});
test('history schema rejects invalid counts, unknown paths, unsafe profiles and drops unknown fields',()=>{
 assert.equal(validateProfile('home-telecom'),'home-telecom');
 for(const v of ['../x','a/b','','.','a'.repeat(33)])assert.throws(()=>validateProfile(v));
 assert.doesNotMatch(JSON.stringify(parseHistory({...snap(1),private:'secret'})),/secret/);
 assert.throws(()=>parseHistory(snap(1,{points:[{...point,successful:2}]})));
 assert.throws(()=>parseHistory(snap(1,{points:[{...point,port:null}]})));
 assert.throws(()=>parseHistory(snap(1,{points:[{...point,target:'other.example'}]})));
});
test('trend detects sustained baseline changes only for matching configuration',()=>{
 const prior=[snap(1),snap(2),snap(3),snap(4,{profile:'other'}),snap(5,{points:[{...point,port:7891,medianMs:1}]})];
 const current=snap(6,{points:[{...point,successful:2,failed:1,medianMs:220}]});
 const trend=analyzeHistory(prior,current);
 assert.equal(trend.series[0].points.length,4);assert.deepEqual(trend.events.map(x=>x.kind),['latency-increase','success-rate-drop']);
 assert.equal(analyzeHistory(prior.slice(0,2),current).events.length,0);
 const unavailable=snap(6,{points:[{...point,successful:1,unavailable:2,medianMs:300}]});
 assert.equal(analyzeHistory(prior,unavailable).events.length,0);
});
test('egress and route changes are separate observations; incomplete routes are excluded',()=>{
 const r={tool:'mtr' as const,family:4 as const,target:'1.1.1.1',fingerprint:'a'.repeat(64),hops:4,responded:true};
 const prior=snap(1,{egress:[{path:'HTTP 代理',port:7890,ip:'1.1.1.1'}],routes:[r]});
 const current=snap(2,{egress:[{path:'HTTP 代理',port:7890,ip:'8.8.8.8'}],routes:[{...r,fingerprint:'b'.repeat(64)}]});
 assert.deepEqual(analyzeHistory([prior],current).events.map(x=>x.kind),['egress-change','route-change']);
 assert.deepEqual(analyzeHistory([prior],{...current,routes:[{...current.routes[0],responded:false}]}).events.map(x=>x.kind),['egress-change']);
});
test('private append and bounded reader preserve archives and skip malformed or linked files',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-history-'));
 try{
  await appendHistory(root,snap(1));await appendHistory(root,snap(2));
  const dir=join(root,'home'),badName=String(Date.parse(snap(3).checkedAt))+'-'+'a'.repeat(36)+'.json';
  await writeFile(join(dir,badName),'{}',{mode:0o600});
  await symlink(join(dir,badName),join(dir,String(Date.parse(snap(4).checkedAt))+'-'+'b'.repeat(36)+'.json'));
  const result=await readHistory(root,'home');assert.equal(result.snapshots.length,2);assert.equal(result.skipped,2);
  assert.equal((await readdir(dir)).length,4);
  await chmod(dir,0o755);await assert.rejects(readHistory(root,'home'));
 }finally{await rm(root,{recursive:true,force:true});}
});
test('snapshot excludes raw local report and hashes route evidence',()=>{
 const report={interfaces:[{address:'secret'}],traces:[{tool:'mtr',family:4,target:'1.1.1.1',result:{status:'ok',value:{destination:'replied',hops:[{ttl:1,ip:'10.0.0.1'}]},elapsedMs:1}}]} as unknown as NetworkReport;
 const s=makeHistory(report,{profile:'home'},snap(1).checkedAt);
 assert.equal(s.routes[0].fingerprint.length,64);assert.doesNotMatch(JSON.stringify(s),/secret|10\.0\.0\.1/);
});
