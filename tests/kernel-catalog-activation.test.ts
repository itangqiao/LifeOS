import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
import { catalogEligibility,planCatalogActivation,type CatalogActivationRecord } from '../src/supervisor/catalog-activation.ts';
const manifest=(id:string,extra:Partial<PluginManifest>={}):PluginManifest=>({apiVersion:1,id,name:id,version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[],...extra});
const parent=manifest('demo.group');
const tool=manifest('managed.worker',{parent:parent.id,kind:'tool',entrypoints:{service:'dist/run'}});
const consumer=manifest('demo.consumer',{dependencies:[{id:tool.id,version:tool.version}]});
const other=manifest('demo.other');
const record=(m:PluginManifest,extra:Partial<CatalogActivationRecord>={}):CatalogActivationRecord=>({manifest:m,source:'static',revision:'rev-'+m.id,desiredEnabled:true,...extra});
const base=[record(consumer),record(tool,{source:'managed',admission:'ready'}),record(other),record(parent)];
const req=(id:string,enabled:boolean)=>({id,enabled,revision:'rev-'+id});
test('mixed parent and precise dependency propagate eligibility in topological order',()=>{
 const states=catalogEligibility(base),map=new Map(states.map(s=>[s.id,s]));
 assert.ok(states.every(s=>s.eligible));
 assert.ok(states.findIndex(s=>s.id===parent.id)<states.findIndex(s=>s.id===tool.id));
 assert.ok(states.findIndex(s=>s.id===tool.id)<states.findIndex(s=>s.id===consumer.id));
 assert.deepEqual(map.get(tool.id)?.blockedBy,[]);
 assert.deepEqual(catalogEligibility([...base].reverse()),states);
});
test('missing or blocked managed evidence fails closed and propagates without changing intent',()=>{
 for(const admission of [undefined,'unknown','blocked'] as const){
  const states=catalogEligibility(base.map(r=>r.manifest.id===tool.id?{...r,admission}:r));
  const m=new Map(states.map(s=>[s.id,s]));
  assert.equal(m.get(tool.id)?.eligible,false);
  assert.equal(m.get(consumer.id)?.eligible,false);
  assert.equal(m.get(consumer.id)?.desiredEnabled,true);
  assert.deepEqual(m.get(consumer.id)?.blockedBy,[tool.id]);
  assert.equal(m.get(other.id)?.eligible,true);
 }
});
test('parent disable reconciles reverse dependency order; re-enable restores only desired children',()=>{
 const disabled=planCatalogActivation(base,req(parent.id,false));
 assert.deepEqual(disabled.eligibilityLost,[consumer.id,tool.id,parent.id]);
 assert.deepEqual(disabled.reconcileOnDisable,[consumer.id,tool.id,parent.id]);
 assert.equal(disabled.after.find(s=>s.id===tool.id)?.desiredEnabled,true);
 const off=base.map(r=>r.manifest.id===parent.id?{...r,desiredEnabled:false}:r);
 const on=planCatalogActivation(off,req(parent.id,true));
 assert.deepEqual(on.eligibilityGained,[parent.id,tool.id,consumer.id]);
 const childOff=off.map(r=>r.manifest.id===tool.id?{...r,desiredEnabled:false}:r);
 assert.deepEqual(planCatalogActivation(childOff,req(parent.id,true)).eligibilityGained,[parent.id]);
 const alreadyOff=planCatalogActivation(off,req(parent.id,false));
 assert.equal(alreadyOff.desiredChanged,false);
 assert.deepEqual(alreadyOff.eligibilityLost,[]);
 assert.deepEqual(alreadyOff.reconcileOnDisable,[consumer.id,tool.id,parent.id]);
});
test('activation rejects stale target, inactive dependency and invalid complete graph',()=>{
 assert.throws(()=>planCatalogActivation(base,{...req(parent.id,false),revision:'old'}),/stale/);
 const off=base.map(r=>r.manifest.id===parent.id?{...r,desiredEnabled:false}:r);
 assert.throws(()=>planCatalogActivation(off,req(tool.id,true)),/cannot activate/);
 assert.throws(()=>catalogEligibility(base.filter(r=>r.manifest.id!==parent.id)),/missing parent/);
 assert.throws(()=>catalogEligibility([...base,base[0]]),/duplicate plugin ID/);
 const unknown=base.map(r=>r.manifest.id===tool.id?{...r,admission:undefined}:r);
 assert.throws(()=>planCatalogActivation(unknown,req(tool.id,true)),/cannot activate/);
});
