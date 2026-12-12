import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { validateManifestSet,parseManifest } from '../../packages/plugin-sdk/src/index.ts';
import { FilesystemSupervisor,type ActivationSnapshot } from './filesystem.ts';
import { localManagedTools,type ManagedTool } from './managed-tools.ts';
import { localApprovals,type ApprovalRecord } from './runtime-approvals.ts';

import type { CatalogEntry,CatalogSnapshot } from './catalog-impact.ts';
import { catalogEligibility,type CatalogActivationRecord } from './catalog-activation.ts';
import { RunReceipts,type RunReceipt } from './run-receipts.ts';
const MAX_ENTRIES=200;
/** Advisory projection of installed records. Never used to authorize lifecycle mutations. */
export function buildCatalog(staticStatus:ActivationSnapshot,managed:readonly ManagedTool[],approvals:readonly ApprovalRecord[],locks={managedLocked:false,approvalLocked:false},observation?:{drainingIds:readonly string[];receipts:readonly RunReceipt[];runtimeLocked:boolean}):CatalogSnapshot{
 const all=[...staticStatus.statuses.map(s=>s.manifest),...managed.map(r=>r.manifest)];
 if(all.length>MAX_ENTRIES)throw Error('unified catalog exceeds 200 installed plugins');
 const ordered=validateManifestSet(all);
 const statics=new Map(staticStatus.statuses.map(s=>[s.manifest.id,s]));
 const tools=new Map(managed.map(r=>[r.manifest.id,r]));
 const current=new Map(approvals.map(r=>[r.approval.pluginId,r]));
 const children=new Map<string,string[]>(),dependents=new Map<string,string[]>();
 const add=(map:Map<string,string[]>,id:string,child:string)=>{const list=map.get(id)??[];list.push(child);map.set(id,list);};
 for(const m of ordered){
  if(m.parent)add(children,m.parent,m.id);
  for(const d of m.dependencies)add(dependents,d.id,m.id);
 }
 const approvalFor=(t:ManagedTool):NonNullable<CatalogEntry['approval']>=>{
  const a=current.get(t.manifest.id);
  if(!a)return 'missing';
  if(a.approvalId!==t.approvalId)return 'changed';
  if(a.state==='revoked')return 'revoked';
  const manifestHash=createHash('sha256').update(JSON.stringify(parseManifest(t.manifest))).digest('hex');
  return a.manifestHash===manifestHash&&a.approval.pluginId===t.manifest.id&&a.approval.version===t.manifest.version&&a.approval.image===t.approval.image&&a.approval.profile===t.approval.profile?'matched':'changed';
 };
 const draining=new Set(observation?.drainingIds??[]);
 const unresolved=new Set((observation?.receipts??[]).filter(r=>r.state!=='cleaned').map(r=>r.pluginId));
 const records:CatalogActivationRecord[]=ordered.map(m=>{
  const s=statics.get(m.id),t=tools.get(m.id);
  if(s)return {manifest:m,source:'static',revision:'observed',desiredEnabled:s.desiredEnabled};
  if(!t)throw Error('catalog installation missing');
  const admission=approvalFor(t)!=='matched'||draining.has(m.id)||unresolved.has(m.id)?'blocked':
   !observation||locks.managedLocked||locks.approvalLocked||observation.runtimeLocked?'unknown':'ready';
  return {manifest:m,source:'managed',revision:t.installationId+':'+t.stateVersion,desiredEnabled:t.enabled,admission};
 });
 const states=new Map(catalogEligibility(records).map(s=>[s.id,s]));
 const entries:CatalogEntry[]=ordered.map(m=>{
  const s=statics.get(m.id),t=tools.get(m.id);
  const state=states.get(m.id)!;
  const eligibility:NonNullable<CatalogEntry['eligibility']>=state.eligible?'eligible':!state.desiredEnabled||state.blockedBy.length||state.admission==='blocked'?'blocked':'unknown';
  const common={eligibility,blockedBy:state.blockedBy,id:m.id,name:m.name,version:m.version,kind:m.kind,...(m.parent?{parent:m.parent}:{}),dependencies:m.dependencies,
   children:(children.get(m.id)??[]).sort(),dependents:(dependents.get(m.id)??[]).sort(),businessResources:m.resources.filter(r=>r.retention==='business').length};
  if(s)return {...common,source:'static',desiredEnabled:s.desiredEnabled,staticEffective:s.effective};
  if(!t)throw Error('catalog installation missing');
  return {...common,source:'managed',desiredEnabled:t.enabled,approval:approvalFor(t),draining:observation?draining.has(m.id):undefined};
 });
 return {entries,checkedAt:new Date().toISOString(),...locks,...(observation?{runtimeLocked:observation.runtimeLocked}:{})};
}
/** Existing static status takes the store lock and may perform normal transaction recovery.
 * Other snapshots are lock-free observations; never hold multiple registry locks for a read.
 */
export async function readUnifiedCatalog(){
 // Match the existing /api/plugins web lock budget: concurrent advisory reads
 // may wait for a cooperating holder, but stale locks remain fail-closed.
 const staticStatus=await new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'),undefined,undefined,500).status();
 const managed=await localManagedTools().snapshot(),approvals=await localApprovals().snapshot();
 const runs=await new RunReceipts(process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs')).snapshot();
 return buildCatalog(staticStatus,managed.records,approvals.records,{managedLocked:managed.locked,approvalLocked:approvals.locked},{drainingIds:managed.drainingIds,receipts:runs.records,runtimeLocked:runs.locked});
}
