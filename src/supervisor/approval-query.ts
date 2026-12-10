import { RuntimeApprovals } from './runtime-approvals.ts';
import { resolve } from 'node:path';
export type ApprovalSummary={approvalId:string;pluginId:string;version:string;profile:'offline-tool-v1'|'offline-service-v1';state:'approved'|'revoked';updatedAt:string};
export type ApprovalSnapshot={records:ApprovalSummary[];total:number;locked:boolean;checkedAt:string};
export async function readApprovalSnapshot(home=process.env.LIFEOS_APPROVAL_HOME??resolve('.lifeos/runtime-approvals')):Promise<ApprovalSnapshot>{
 const {records,locked}=await new RuntimeApprovals(home).snapshot();
 records.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.approval.pluginId.localeCompare(b.approval.pluginId));
 return {total:records.length,locked,checkedAt:new Date().toISOString(),records:records.slice(0,100).map(r=>({
  approvalId:r.approvalId,pluginId:r.approval.pluginId,version:r.approval.version,profile:r.approval.profile,state:r.state,updatedAt:r.updatedAt
 }))};
}
