import { resolve } from 'node:path';
import { validateManifestSet,type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { FilesystemSupervisor,type ActivationSnapshot } from './filesystem.ts';
import { localManagedTools,type ManagedTool } from './managed-tools.ts';
import { localApprovals,type ApprovalRecord } from './runtime-approvals.ts';

import type { CatalogEntry,CatalogSnapshot } from './catalog-impact.ts';
const MAX_ENTRIES=200;
/** Advisory projection of installed records. Never used to authorize lifecycle mutations. */
export function buildCatalog(staticStatus:ActivationSnapshot,managed:readonly ManagedTool[],approvals:readonly ApprovalRecord[],locks={managedLocked:false,approvalLocked:false}):CatalogSnapshot{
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
 const entries:CatalogEntry[]=ordered.map(m=>{
  const s=statics.get(m.id),t=tools.get(m.id);
  const common={id:m.id,name:m.name,version:m.version,kind:m.kind,...(m.parent?{parent:m.parent}:{}),dependencies:m.dependencies,
   children:(children.get(m.id)??[]).sort(),dependents:(dependents.get(m.id)??[]).sort(),businessResources:m.resources.filter(r=>r.retention==='business').length};
  if(s)return {...common,source:'static',desiredEnabled:s.desiredEnabled,staticEffective:s.effective};
  if(!t)throw Error('catalog installation missing');
  const a=current.get(m.id);
  const approval:CatalogEntry['approval']=!a?'missing':a.approvalId!==t.approvalId?'changed':a.state==='revoked'?'revoked':'matched';
  return {...common,source:'managed',desiredEnabled:t.enabled,approval};
 });
 return {entries,checkedAt:new Date().toISOString(),...locks};
}
/** Existing static status takes the store lock and may perform normal transaction recovery.
 * Other snapshots are lock-free observations; never hold multiple registry locks for a read.
 */
export async function readUnifiedCatalog(){
 const staticStatus=await new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store')).status();
 const managed=await localManagedTools().snapshot(),approvals=await localApprovals().snapshot();
 return buildCatalog(staticStatus,managed.records,approvals.records,{managedLocked:managed.locked,approvalLocked:approvals.locked});
}
