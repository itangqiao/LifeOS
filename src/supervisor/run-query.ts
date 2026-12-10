import { RunReceipts } from './run-receipts.ts';
import { resolve } from 'node:path';
export type RunSummary={runId:string;pluginId:string;version:string;createdAt:string;state:'pending'|'cleaned'|'uncertain';approvalId?:string;exitCode?:number;cleanupSource?:'execution'|'recovery'};
export type RunSnapshot={records:RunSummary[];total:number;locked:boolean;checkedAt:string};
export async function readRunSnapshot(home=process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs')):Promise<RunSnapshot>{
 const {records,locked}=await new RunReceipts(home).snapshot();
 records.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.runId.localeCompare(b.runId));
 return {total:records.length,locked,checkedAt:new Date().toISOString(),records:records.slice(0,100).map(r=>({
  runId:r.runId,pluginId:r.pluginId,version:r.version,createdAt:r.createdAt,state:r.state,...(r.approvalId===undefined?{}:{approvalId:r.approvalId}),...(r.exitCode===undefined?{}:{exitCode:r.exitCode}),...(r.cleanupEvidence?{cleanupSource:r.cleanupEvidence.source}:{})
 }))};
}
