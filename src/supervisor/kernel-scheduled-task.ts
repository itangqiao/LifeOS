import {FilesystemSupervisor} from './filesystem.ts';
import {planIntelligenceTask,runIntelligenceTask,listKernelTasks,type TaskPublicationGate,type DailyTaskOptions} from './kernel-intelligence-task.ts';
import type {ReleaseReport} from '../../plugins/ai-intelligence/src/releases.ts';

export const INTELLIGENCE_QUEUE='lifeos-intelligence-refresh';
export const INTELLIGENCE_DAILY_CRON='0 8 * * *';
export const INTELLIGENCE_DAILY_ZONE='Asia/Shanghai';
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const revisionPattern=new RegExp('^'+uuid+':'+uuid+'$'),idPattern=new RegExp('^'+uuid+'$');
export type IntelligenceJobBinding={task:'ai.intelligence.refresh';revision:string};
async function revision(root:string){
 const records=await new FilesystemSupervisor(root).catalogWriteRecords();
 const current=records.find(r=>r.source==='static'&&r.manifest.id==='ai.intelligence');
 if(!current?.desiredEnabled||!revisionPattern.test(current.revision))throw Error('enabled intelligence installation required');
 return current.revision;
}
/** Internal trusted operator/worker contract, no public scheduling authorization.
 * A binding intentionally expires on disable, re-enable or reinstall.
 * The existing page CAS still handles a concurrent change during collection. */
export async function bindIntelligenceJob(root:string):Promise<IntelligenceJobBinding>{
 const before=await revision(root);
 await planIntelligenceTask(root);
 if(await revision(root)!==before)throw Error('intelligence installation changed');
 return {task:'ai.intelligence.refresh',revision:before};
}
function parse(data:unknown):IntelligenceJobBinding{
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid intelligence job binding');
 const d=data as Record<string,unknown>;
 if(Object.keys(d).length!==2||d.task!=='ai.intelligence.refresh'||typeof d.revision!=='string'||!revisionPattern.test(d.revision))throw Error('invalid intelligence job binding');
 return {task:d.task,revision:d.revision};
}
/** Thin queue delivery adapter. The existing receipt ID is the delivery ID.
 * Never acknowledge an uncertain receipt as successful or execute it again.
 * The queue is not authoritative for publication; the task store is.
 * Only the isolated pg-boss fixture currently calls this adapter. */
export async function dispatchIntelligenceJob(root:string,delivery:{id:string;data:unknown},collect?:()=>Promise<ReleaseReport>,publicationGate?:TaskPublicationGate,daily?:DailyTaskOptions){
 if(typeof delivery.id!=='string'||!idPattern.test(delivery.id))throw Error('invalid intelligence delivery identity');
 const id=delivery.id,binding=parse(delivery.data);
 if((await listKernelTasks(root)).some(r=>r.id===id))throw Error('delivery already recorded; inspect authoritative task receipt');
 if(await revision(root)!==binding.revision)throw Error('stale scheduled installation revision');
 const plan=await planIntelligenceTask(root);
 if(await revision(root)!==binding.revision)throw Error('stale scheduled installation revision');
 const done=await runIntelligenceTask(root,plan,collect,id,publicationGate,daily);
 if(done.state!=='succeeded')throw Error('intelligence task result not successful; inspect authoritative receipt');
 return {taskId:done.id,state:done.state,changed:done.changed,historicalSources:done.historicalSources,...(done.daily?{daily:done.daily}:{})};
}
