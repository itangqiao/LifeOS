import { localManagedTools } from './managed-tools.ts';
import { localApprovals } from './runtime-approvals.ts';
import { managedApprovalStatus, type ManagedApprovalStatus } from './managed-approval.ts';
export type ManagedSummary={id:string;name:string;version:string;enabled:boolean;approval:ManagedApprovalStatus;updatedAt:string};
export type ManagedSnapshot={records:ManagedSummary[];total:number;locked:boolean;checkedAt:string};
export async function readManagedSnapshot(tools=localManagedTools(),approvals=localApprovals()):Promise<ManagedSnapshot>{
 const {records,locked}=await tools.snapshot(),a=await approvals.snapshot();
 const byId=new Map(a.records.map(r=>[r.approval.pluginId,r]));
 records.sort((a,b)=>a.manifest.id.localeCompare(b.manifest.id));
 return {total:records.length,locked,checkedAt:new Date().toISOString(),records:records.slice(0,100).map(r=>{
  const approval=managedApprovalStatus(r,byId.get(r.manifest.id));
  return {id:r.manifest.id,name:r.manifest.name,version:r.manifest.version,enabled:r.enabled,approval,updatedAt:r.updatedAt};
 })};
}
