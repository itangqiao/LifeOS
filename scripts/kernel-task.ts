import {resolve} from 'node:path';
import {listKernelTasks,planIntelligenceTask,runIntelligenceTask,observeKernelTasks,recoverIntelligenceTask,requestIntelligenceTaskCancellation} from '../src/supervisor/kernel-intelligence-task.ts';
import {bindIntelligenceJob} from '../src/supervisor/kernel-scheduled-task.ts';
import {inspectIntelligenceSchedule,approveIntelligenceSchedule,revokeIntelligenceSchedule} from '../src/supervisor/kernel-schedule-authority.ts';
const root=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
async function main(){
 const [cmd,...args]=process.argv.slice(2);
 let result:unknown;
 if(cmd==='list'&&!args.length)result=await listKernelTasks(root);
 else if(cmd==='status'&&!args.length)result=await observeKernelTasks(root);
 else if(cmd==='schedule-status'&&!args.length)result=await inspectIntelligenceSchedule(root);
 else if(cmd==='schedule-preview'&&!args.length)result=await bindIntelligenceJob(root);
 else if(cmd==='schedule-approve'&&args.length===2&&args[1]==='--confirm-daily-refresh')result=await approveIntelligenceSchedule(root,args[0]);
 else if(cmd==='schedule-approve'&&args.length===2&&args[1]==='--confirm-daily-report-and-inbox')result=await approveIntelligenceSchedule(root,args[0],'daily-local-inbox');
 else if(cmd==='schedule-revoke'&&args.length===2&&args[1]==='--confirm-revoke-schedule')result=await revokeIntelligenceSchedule(root,args[0]);
 else if(cmd==='cancel'&&args.length===2&&args[1]==='--confirm-local-cancel')result=await requestIntelligenceTaskCancellation(root,args[0]);
 else if(cmd==='recover'&&args.length===2&&args[1]==='--confirm-local-interruption')result=await recoverIntelligenceTask(root,args[0]);
 else if(cmd==='preview'&&args.length===1&&args[0]==='ai.intelligence.refresh')result=await planIntelligenceTask(root);
 else if(cmd==='run'&&args.length===4&&args[0]==='ai.intelligence.refresh'&&args[3]==='--confirm-local-task'){
  const row=await runIntelligenceTask(root,{id:'ai.intelligence',token:args[1],sha256:args[2]});
  result=row;if(row.state!=='succeeded')process.exitCode=1;
 }else throw Error('Usage: kernel-task schedule-status | schedule-preview | schedule-approve <revision> --confirm-daily-refresh | schedule-approve <revision> --confirm-daily-report-and-inbox | schedule-revoke <grantId> --confirm-revoke-schedule | list | status | cancel <taskId> --confirm-local-cancel | recover <taskId> --confirm-local-interruption | preview ai.intelligence.refresh | run ai.intelligence.refresh <token> <sha256> --confirm-local-task');
 console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
