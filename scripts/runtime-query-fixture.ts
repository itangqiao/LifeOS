import { createHash } from 'node:crypto';
import { localApprovals } from '../src/supervisor/runtime-approvals.ts';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
const home=process.env.LIFEOS_RUNTIME_HOME;if(!home||process.env.GITHUB_ACTIONS!=='true')throw Error('CI fixture only');
const store=new RunReceipts(home);
if(!process.env.LIFEOS_APPROVAL_HOME)throw Error('CI approval fixture requires isolated home');
const approvalIds=new Map<string,string>();
for(const pluginId of ['ci.completed','ci.uncertain']){
 const manifest={apiVersion:1,id:pluginId,name:'CI fixture',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
 const r=await localApprovals().approve(manifest,{pluginId,version:'0.1.0',image:'ghcr.io/example/test@sha256:'+'a'.repeat(64),profile:'offline-tool-v1'});
 approvalIds.set(pluginId,r.approvalId);
 if(pluginId==='ci.uncertain')await localApprovals().revoke(pluginId);
}
await store.locked(async root=>{
 const j=store.journal(root,'fixture-daemon');
 const records=[['11111111-1111-4111-8111-111111111111','ci.completed'],['22222222-2222-4222-8222-222222222222','ci.uncertain']];
 for(const [runId,pluginId] of records){
  await j.begin({runId,pluginId,approvalId:approvalIds.get(pluginId),version:'0.1.0',image:'ghcr.io/example/test@sha256:'+'a'.repeat(64),name:'lifeos-offline-'+createHash('sha256').update(pluginId).digest('hex').slice(0,32)+'-'+runId.slice(0,12)});
  await j.finish(runId,pluginId==='ci.completed'?'cleaned':'uncertain',pluginId==='ci.completed'?0:undefined);
 }
});
