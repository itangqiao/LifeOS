import { planDiagnosticJob,type JobPlan } from './job-plan.ts';
export type StageId=JobPlan['stages'][number]['id'];
export type ViewStage={id:StageId;label:string;state:'blocked';requestUpperBound:number|null;permissionIntents:string[]};
export type JobView={digest:string;status:'blocked-pending-kernel-contract';progress:null;stages:ViewStage[];nextAction:'await-kernel-contract';permissionIntents:string[];schedule:{intervalMinutes:number;dailyRunsUpperBound:number}|null;httpsSamplesUpperBound:number};
/** Recompute a view from validated input; caller-supplied receipts, progress and grants are never authoritative. */
export function projectDiagnosticJob(raw:unknown):JobView{
 const plan=planDiagnosticJob(raw);
 const interval=plan.request.trigger.kind==='scheduled'?plan.request.trigger.intervalMinutes:null;
 return {
  digest:plan.digest,status:'blocked-pending-kernel-contract',progress:null,nextAction:'await-kernel-contract',
  stages:plan.stages.map(s=>({id:s.id,label:s.label,state:'blocked',requestUpperBound:s.requestUpperBound,permissionIntents:[...s.requires]})),
  permissionIntents:[...plan.permissionIntents],
  schedule:interval===null?null:{intervalMinutes:interval,dailyRunsUpperBound:Math.ceil(1440/interval)},
  httpsSamplesUpperBound:plan.qualitySamplesUpperBound
 };
}
