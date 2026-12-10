import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
import { planCatalogWrite, assertCatalogWriteCurrent, type CatalogWriteRecord } from '../src/supervisor/catalog-write-plan.ts';

const manifest=(id:string, extra:Partial<PluginManifest>={}):PluginManifest=>({
 apiVersion:1,id,name:id,version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[],...extra
});
const record=(m:PluginManifest,source:CatalogWriteRecord['source']='static'):CatalogWriteRecord=>({
 manifest:m,source,revision:'revision-'+m.id,desiredEnabled:false
});
const group=record(manifest('demo.group'));
const tool=manifest('managed.tool',{kind:'tool',entrypoints:{service:'dist/run'},parent:'demo.group'});
const consumer=record(manifest('demo.consumer',{dependencies:[{id:tool.id,version:tool.version}]}));
const installed=record(tool,'managed');

test('mixed candidate install validates parent and dependency-first order',()=>{
 const request={action:'install',source:'managed',manifest:tool} as const;
 const plan=planCatalogWrite([group],request);
 assert.deepEqual(plan.activationOrder,[group.manifest.id,tool.id]);
 assert.deepEqual(plan.affected,[tool.id]);
 assert.throws(()=>planCatalogWrite([],request),/missing parent/);
 assert.throws(()=>planCatalogWrite([group,installed],request),/already installed/);
});
test('invalid complete graph and cross-registry duplicate fail closed',()=>{
 assert.throws(()=>planCatalogWrite([group,record(group.manifest,'managed')],{action:'uninstall',id:group.manifest.id}),/duplicate plugin ID/);
 assert.throws(()=>planCatalogWrite([group,consumer],{action:'uninstall',id:group.manifest.id}),/missing dependency/);
});
test('uninstall follows mixed descendants in reverse topology and blocks external dependents',()=>{
 const child=record(manifest('demo.child',{parent:tool.id}));
 const request={action:'uninstall',id:group.manifest.id} as const;
 const plan=planCatalogWrite([child,installed,group],request);
 assert.deepEqual(plan.affected,[child.manifest.id,tool.id,group.manifest.id]);
 assert.deepEqual(plan.activationOrder,[]);
 assert.throws(()=>planCatalogWrite([consumer,child,installed,group],request),/dependent plugins block uninstall: demo.consumer/);
});
test('prospective replacement checks exact dependent version and cycles',()=>{
 const request={action:'replace',id:tool.id,manifest:{...tool,version:'2.0.0'}} as const;
 assert.throws(()=>planCatalogWrite([group,installed,consumer],request),/dependency version mismatch/);
 const cyclic={...group.manifest,parent:tool.id};
 assert.throws(()=>planCatalogWrite([group,installed],{action:'replace',id:group.manifest.id,manifest:cyclic}),/circular dependency/);
 assert.throws(()=>planCatalogWrite([group,installed],{action:'replace',id:tool.id,manifest:group.manifest}),/ID must match/);
 assert.deepEqual(planCatalogWrite([group,installed],request).affected,[tool.id]);
});
test('plan is stable across registry enumeration order and rejects stale revisions',()=>{
 const request={action:'uninstall',id:tool.id} as const;
 const plan=planCatalogWrite([group,installed],request);
 assert.equal(plan.token,planCatalogWrite([installed,group],request).token);
 assert.deepEqual(assertCatalogWriteCurrent([installed,group],request,plan.token),plan);
 assert.throws(()=>assertCatalogWriteCurrent([group,{...installed,revision:'new'}],request,plan.token),/stale/);
 assert.throws(()=>assertCatalogWriteCurrent([group,{...installed,desiredEnabled:true}],request,plan.token),/stale/);
 assert.throws(()=>assertCatalogWriteCurrent([group,{...installed,source:'static'}],request,plan.token),/stale/);
 assert.throws(()=>assertCatalogWriteCurrent([group,installed],{action:'uninstall',id:group.manifest.id},plan.token),/stale/);
});
test('snapshot rejects invalid revision and limits complete graph size',()=>{
 const request={action:'uninstall',id:group.manifest.id} as const;
 assert.throws(()=>planCatalogWrite([{...group,revision:''}],request),/invalid registry/);
 const records=Array.from({length:200},(_,i)=>record(manifest('demo.p'+i)));
 assert.throws(()=>planCatalogWrite(records,{action:'install',source:'static',manifest:manifest('demo.extra')}),/exceeds 200/);
 assert.throws(()=>planCatalogWrite([...records,group],request),/exceeds 200/);
});
