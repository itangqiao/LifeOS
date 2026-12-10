import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { evaluateMonitor,parseMonitor } from '../plugins/network-diagnostics/src/monitor.ts';
import { parseMonitorConfig,monitorArgs } from '../plugins/network-diagnostics/src/monitor-config.ts';
import { analyzeHistory,withHistoryLock,appendHistory,readHistory,type HistorySnapshot } from '../plugins/network-diagnostics/src/history.ts';
const config='a'.repeat(64),key='www.google.com / IPv4 直连 / 3';
const sample=(day:number,ms:number|null,success=3,unavailable=0):HistorySnapshot=>({schema:1,profile:'home',checkedAt:new Date(Date.UTC(2026,0,day)).toISOString(),points:[{target:'www.google.com',path:'IPv4 直连',port:null,attempted:3,successful:success,failed:3-success-unavailable,unavailable,medianMs:ms}],egress:[],routes:[]});
const prior=[sample(1,100),sample(2,100),sample(3,100)];
test('monitor opens once, keeps initial baseline and recovers only on valid evidence',()=>{
 const high=sample(4,220,2),a=evaluateMonitor(high,analyzeHistory(prior,high),config);
 assert.deepEqual(a.transitions.map(x=>x.state),['opened','opened']);assert.equal(a.active.length,2);
 const again=sample(5,300,2),b=evaluateMonitor(again,analyzeHistory([...prior,high],again),config,a);assert.equal(b.transitions.length,0);assert.equal(b.active[0].baseline,100);
 const missing=sample(6,null,0,3),c=evaluateMonitor(missing,analyzeHistory(prior,missing),config,b);assert.equal(c.active.length,2);assert.equal(c.transitions.length,0);
 const recovered=sample(7,120),d=evaluateMonitor(recovered,analyzeHistory(prior,recovered),config,c);assert.equal(d.active.length,0);assert.deepEqual(d.transitions.map(t=>t.state),['recovered','recovered']);
 assert.equal(a.active[0].key,key);
});
test('configuration change resets old alerts without false recovery and invalid state is rejected',()=>{
 const high=sample(4,220,2),a=evaluateMonitor(high,analyzeHistory(prior,high),config);
 const b=evaluateMonitor(high,analyzeHistory(prior,high),'b'.repeat(64),a);
 assert.equal(b.reset,true);assert.equal(b.active.length,0);assert.equal(b.transitions.length,0);
 assert.throws(()=>parseMonitor({...a,active:[a.active[0],a.active[0]]}));
});
test('monitor config only allows bounded probes and explicit authorized public target',()=>{
 const c=parseMonitorConfig({schema:1,profile:'home',samples:3,egress:false,httpPort:7890});
 const args=monitorArgs(c);assert.ok(args.includes('--monitor'));assert.ok(args.includes('--proxy-port=7890'));assert.ok(!args.includes('--egress'));
 for(const x of [{...c,samples:6},{...c,command:'echo'},{...c,trace:{tool:'mtr',family:4,target:'127.0.0.1'}}])assert.throws(()=>parseMonitorConfig(x));
});
test('profile lock rejects concurrent runs, releases after failure and persists monitor state',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-monitor-'));
 try{
  await withHistoryLock(root,'home',async()=>{await assert.rejects(withHistoryLock(root,'home',async()=>{}));await withHistoryLock(root,'other',async()=>{});});
  await assert.rejects(withHistoryLock(root,'home',async()=>{throw Error('fixture');}));
  const s=sample(4,220,2);s.monitor=evaluateMonitor(s,analyzeHistory(prior,s),config);
  await withHistoryLock(root,'home',()=>appendHistory(root,s));
  assert.deepEqual((await readHistory(root,'home')).snapshots[0].monitor,s.monitor);
 }finally{await rm(root,{recursive:true,force:true});}
});
