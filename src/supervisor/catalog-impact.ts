import type { ManagedApprovalStatus } from './managed-approval.ts';
import type { PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
export type CatalogEntry={
 id:string;name:string;version:string;kind:PluginManifest['kind'];source:'static'|'managed';
 parent?:string;dependencies:{id:string;version:string}[];children:string[];dependents:string[];
 desiredEnabled:boolean;staticEffective?:boolean;approval?:ManagedApprovalStatus;
 businessResources:number;
 /** Read-only graph observation, never an execution authorization. */
 eligibility?:'eligible'|'blocked'|'unknown';blockedBy?:string[];draining?:boolean;
};
export type CatalogSnapshot={entries:CatalogEntry[];checkedAt:string;managedLocked:boolean;approvalLocked:boolean;runtimeLocked?:boolean};
export type CatalogImpact={id:string;descendants:string[];uninstallAffected:string[];uninstallBlockers:string[];disableImpact:string[];mixedRemovalBlockers:string[]};
/** Entries are dependency-first; compute transitive impact in that order. */
export function catalogImpact(snapshot:CatalogSnapshot,id:string):CatalogImpact{
 if(!snapshot.entries.some(e=>e.id===id))throw Error('plugin not installed in catalog');
 const descendants=new Set([id]),disable=new Set([id]);
 for(const e of snapshot.entries){
  if(e.parent&&descendants.has(e.parent))descendants.add(e.id);
  if((e.parent&&disable.has(e.parent))||e.dependencies.some(d=>disable.has(d.id)))disable.add(e.id);
 }
 return {id,descendants:snapshot.entries.filter(e=>e.id!==id&&descendants.has(e.id)).map(e=>e.id),
  uninstallAffected:snapshot.entries.filter(e=>descendants.has(e.id)).reverse().map(e=>e.id),
  uninstallBlockers:snapshot.entries.filter(e=>!descendants.has(e.id)&&e.dependencies.some(d=>descendants.has(d.id))).map(e=>e.id),
  disableImpact:snapshot.entries.filter(e=>e.id!==id&&disable.has(e.id)).map(e=>e.id),
  mixedRemovalBlockers:snapshot.entries.filter(e=>e.id!==id&&descendants.has(e.id)&&e.source==='managed'&&snapshot.entries.find(x=>x.id===id)?.source==='static').map(e=>e.id)};
}
