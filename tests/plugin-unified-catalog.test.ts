import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { parseManifest } from '../packages/plugin-sdk/src/index.ts';
import assert from 'node:assert/strict';
import { buildCatalog } from '../src/supervisor/unified-catalog.ts';
import { catalogImpact } from '../src/supervisor/catalog-impact.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
import type { ActivationSnapshot } from '../src/supervisor/filesystem.ts';
import type { ManagedTool } from '../src/supervisor/managed-tools.ts';
import type { ApprovalRecord } from '../src/supervisor/runtime-approvals.ts';
const manifest=(id:string,extra:Partial<PluginManifest>={}):PluginManifest=>({apiVersion:1,id,name:id,version:'0.1.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[],...extra});
const stat=(...ms:PluginManifest[]):ActivationSnapshot=>({plugins:ms,statuses:ms.map(m=>({manifest:m,desiredEnabled:true,effective:true,blockedBy:[]})),token:'private-token'});
const dep=(id:string)=>({id,version:'0.1.0'});
const tool=(id='managed.worker'):ManagedTool=>({schema:1,installationId:'installation-private',manifest:manifest(id,{kind:'tool',entrypoints:{service:'dist/worker'}}),approval:{pluginId:id,version:'0.1.0',image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64),profile:'offline-tool-v1'},approvalId:'approval-private',enabled:true,updatedAt:'2026-12-10T00:00:00Z',stateVersion:'state-private'});
const approval=(t:ManagedTool,extra:Partial<ApprovalRecord>={}):ApprovalRecord=>({schema:1,approvalId:t.approvalId,approval:t.approval,manifestHash:createHash('sha256').update(JSON.stringify(parseManifest(t.manifest))).digest('hex'),state:'approved',updatedAt:t.updatedAt,...extra});
test('mixed installed catalog projects both registries without private tokens or image references',()=>{
 const t=tool(),s=buildCatalog(stat(manifest('demo.parent')),[t],[approval(t)],{managedLocked:true,approvalLocked:true});
 assert.deepEqual(s.entries.map(e=>e.id),['demo.parent','managed.worker']);
 assert.equal(s.entries[0].staticEffective,true);assert.equal(s.entries[1].staticEffective,undefined);
 assert.equal(s.entries[1].approval,'matched');assert.equal(s.managedLocked,true);assert.equal(s.approvalLocked,true);
 for(const value of ['private-token','installation-private','state-private','approval-private','ghcr.io',approval(t).manifestHash])assert.equal(JSON.stringify(s).includes(value),false);
});
test('dependency impact separates descendants, direct uninstall blockers and transitive disable impact',()=>{
 const root=manifest('demo.root'),child=manifest('demo.child',{parent:root.id}),grand=manifest('demo.grand',{parent:child.id}),
 consumer=manifest('demo.consumer',{dependencies:[dep(child.id)]}),tail=manifest('demo.tail',{dependencies:[dep(consumer.id)]}),other=manifest('demo.other');
 const s=buildCatalog(stat(tail,grand,consumer,child,root,other),[],[]);
 const p=catalogImpact(s,root.id);
 assert.deepEqual(p.descendants,[child.id,grand.id]);assert.deepEqual(p.uninstallAffected,[grand.id,child.id,root.id]);
 assert.deepEqual(p.uninstallBlockers,[consumer.id]);assert.deepEqual(new Set(p.disableImpact),new Set([child.id,grand.id,consumer.id,tail.id]));
 assert.deepEqual(s.entries.find(e=>e.id===child.id)?.dependents,[consumer.id]);
 assert.deepEqual(s.entries.find(e=>e.id===root.id)?.children,[child.id]);
 assert.throws(()=>catalogImpact(s,'missing'),/not installed/);
});
test('catalog preserves desired activation separately from observed effective and approval status',()=>{
 const t=tool(),m=manifest('demo.root'),s=stat(m);s.statuses[0].effective=false;
 for(const [a,label] of [[[], 'missing'],[[approval(t,{state:'revoked'})],'revoked'],[[approval(t,{approvalId:'changed'})],'changed']] as const){
  const c=buildCatalog(s,[t],a);assert.equal(c.entries[0].desiredEnabled,true);assert.equal(c.entries[0].staticEffective,false);assert.equal(c.entries[1].approval,label);
 }
});
test('duplicate identities, missing dependencies, wrong versions and cycles fail the complete catalog',()=>{
 const t=tool();
 assert.throws(()=>buildCatalog(stat(manifest(t.manifest.id)),[t],[]),/duplicate/);
 assert.throws(()=>buildCatalog(stat(manifest('demo.a',{dependencies:[dep('demo.missing')]})),[],[]),/missing dependency/);
 assert.throws(()=>buildCatalog(stat(manifest('demo.a',{dependencies:[{id:'demo.b',version:'9.0.0'}]}),manifest('demo.b')),[],[]),/version mismatch/);
 assert.throws(()=>buildCatalog(stat(manifest('demo.a',{dependencies:[dep('demo.b')]}),manifest('demo.b',{dependencies:[dep('demo.a')]})),[],[]),/circular dependency/);
});
test('catalog refuses oversized inventories rather than silently omitting dependency targets',()=>{
 assert.throws(()=>buildCatalog(stat(...Array.from({length:201},(_,i)=>manifest('demo.p'+i))),[],[]),/exceeds 200/);
});
