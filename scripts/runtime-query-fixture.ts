import { createHash } from 'node:crypto';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
const home=process.env.LIFEOS_RUNTIME_HOME;if(!home||process.env.GITHUB_ACTIONS!=='true')throw Error('CI fixture only');
const store=new RunReceipts(home);
await store.locked(async root=>{
 const j=store.journal(root,'fixture-daemon');
 const records=[['11111111-1111-4111-8111-111111111111','ci.completed'],['22222222-2222-4222-8222-222222222222','ci.uncertain']];
 for(const [runId,pluginId] of records){
  await j.begin({runId,pluginId,version:'0.1.0',image:'ghcr.io/example/test@sha256:'+'a'.repeat(64),name:'lifeos-offline-'+createHash('sha256').update(pluginId).digest('hex').slice(0,32)+'-'+runId.slice(0,12)});
  await j.finish(runId,pluginId==='ci.completed'?'cleaned':'uncertain',pluginId==='ci.completed'?0:undefined);
 }
});
