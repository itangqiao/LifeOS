import {lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {inspectIntelligenceSchedule,approveIntelligenceSchedule} from './kernel-schedule-authority.ts';
import {bindIntelligenceJob} from './kernel-scheduled-task.ts';
import {listKernelTasks} from './kernel-intelligence-task.ts';

const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
async function workerLockObserved(root:string){
 const requested=resolve(root);let path:string;
 try{
  const st=await lstat(requested);
  if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe scheduler root');
  path=join(await realpath(requested),'.kernel-scheduler','.worker-lock');
  const s=await lstat(path);
  if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe worker lock');
  return true;
 }catch(e){if(missing(e))return false;throw e;}
}
/** Read-only, intentionally advisory observations. A lock is not proof of
 * liveness; a claim is not proof of a completed or delivered report.
 * No credentials, file paths, page hashes, job payloads or report bodies. */
export async function observeScheduleSettings(root:string){
 const {grant,cron,timezone}=await inspectIntelligenceSchedule(root);
 let installation:'enabled'|'disabled'|'missing'|'unconfirmed'='unconfirmed',matches=false;
 try{
  // The schedule and workspace can mount together. Wait only for acquisition
  // using the web catalog budget; never retry a grant or clear a peer lock.
  const records=await new FilesystemSupervisor(root,undefined,undefined,500).catalogWriteRecords();
  const item=records.find(r=>r.source==='static'&&r.manifest.id==='ai.intelligence');
  installation=!item?'missing':item.desiredEnabled?'enabled':'disabled';
  matches=!!item&&!!grant&&item.revision===grant.revision&&item.desiredEnabled;
 }catch{/* transient catalog contention or failure is unconfirmed */}
 const workerLock=await workerLockObserved(root);
 let lastOutcome:'running'|'cancelled'|'unconfirmed'|'succeeded'|'claimed-no-receipt'|null=null;
 if(grant?.lastDelivery){
  try{
   const row=(await listKernelTasks(root)).find(r=>r.id===grant.lastDelivery);
   lastOutcome=row?.state??'claimed-no-receipt';
  }catch{lastOutcome='unconfirmed';}
 }
 return {cron,timezone,checkedAt:new Date().toISOString(),advisory:true as const,installation,workerLock,
  grant:grant?{id:grant.id,state:grant.state,scope:grant.scope??'refresh',current:matches,approvedAt:grant.approvedAt,updatedAt:grant.updatedAt,lastDay:grant.lastDay,lastOutcome}:null};
}
export type ScheduleSettingsSnapshot=Awaited<ReturnType<typeof observeScheduleSettings>>;
export async function previewDailySchedule(root:string){
 const before=await inspectIntelligenceSchedule(root);
 if(before.grant?.state==='approved')throw Error('revoke existing schedule approval first');
 const binding=await bindIntelligenceJob(root);
 const after=await inspectIntelligenceSchedule(root);
 if(after.grant?.state==='approved'||(after.grant?.id??null)!==(before.grant?.id??null))throw Error('schedule approval changed; refresh preview');
 return {revision:binding.revision,priorGrantId:before.grant?.id??null,scope:'daily-local-inbox' as const,cron:before.cron,timezone:before.timezone};
}
export async function approveDailySchedule(root:string,revision:string,priorGrantId:string|null){
 const grant=await approveIntelligenceSchedule(root,revision,'daily-local-inbox',priorGrantId);
 return {id:grant.id,state:grant.state,scope:grant.scope};
}
