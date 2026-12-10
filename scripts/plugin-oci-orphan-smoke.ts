import assert from 'node:assert/strict';
import { spawn,execFileSync } from 'node:child_process';
import { randomUUID,createHash } from 'node:crypto';
import { readFile,lstat,rm } from 'node:fs/promises';
import { join } from 'node:path';
import { once } from 'node:events';
import { RunReceipts } from '../src/supervisor/run-receipts.ts';
import { recoverLocalRun } from '../src/supervisor/oci-adapter.ts';
const image=process.argv[2],home=process.env.LIFEOS_RUNTIME_HOME;
if(!image||!home||process.env.GITHUB_ACTIONS!=='true')throw Error('CI fixture only');
const docker=process.env.LIFEOS_DOCKER_BIN??'/usr/bin/docker';
const call=(...args:string[])=>execFileSync(docker,args,{encoding:'utf8',timeout:10000}).trim();
const runId=randomUUID(),pluginId='ci.orphan',name='lifeos-offline-'+createHash('sha256').update(pluginId).digest('hex').slice(0,32)+'-'+runId.slice(0,12);
const store=new RunReceipts(home);
const daemon=call('info','--format','{{.ID}}');
const record={runId,pluginId,version:'0.1.0',image,name};
const childCode="import { RunReceipts } from './src/supervisor/run-receipts.ts'; const [home,daemon,record]=process.argv.slice(1); await new RunReceipts(home).locked(async root=>{await new RunReceipts(home).journal(root,daemon).begin(JSON.parse(record)); console.log('fixture-ready'); await new Promise(()=>{setInterval(()=>{},1000);});});";
const child=spawn(process.execPath,['--experimental-strip-types','--input-type=module','-e',childCode,home,daemon,JSON.stringify(record)],{stdio:['ignore','pipe','inherit']});
let id='';
try{
 await new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('fixture readiness timeout')),10000);
  child.once('error',e=>{clearTimeout(timer);reject(e);});
  child.stdout.on('data',b=>{if(String(b).includes('fixture-ready')){clearTimeout(timer);resolve();}});
 });
 // An actual container owned by the persisted pending receipt. The fixture does not run untrusted code.
 id=call('create','--name='+name,'--label=lifeos.run='+runId,'--label=lifeos.plugin='+pluginId,'--network=none','--read-only','--cap-drop=ALL','--user=65532:65532',image);
 const closed=once(child,'close');child.kill('SIGKILL');await closed;
 assert.equal(JSON.parse(await readFile(join(home,runId+'.json'),'utf8')).state,'pending');
 assert.ok((await lstat(join(home,'.lock'))).isDirectory());
 // The test knows the exact killed writer and uses an isolated CI store.
 await rm(join(home,'.lock'),{recursive:true});
 const recovered=await recoverLocalRun(runId);
 assert.equal(recovered.currentlyAbsent,true);assert.equal(recovered.state,'cleaned');assert.equal(recovered.observation,'removed');
 assert.equal(call('ps','-aq','--filter','label=lifeos.run='+runId),'');
 const receipt=await store.readCurrent(runId);assert.equal(receipt.state,'cleaned');assert.equal(receipt.cleanupEvidence?.containerId,id);assert.equal(receipt.cleanupEvidence?.source,'recovery');
 const repeated=await recoverLocalRun(runId);assert.equal(repeated.currentlyAbsent,true);assert.equal(repeated.observation,'absent');assert.equal(repeated.state,'cleaned');
 assert.deepEqual((await store.readCurrent(runId)).cleanupEvidence,receipt.cleanupEvidence);
 const absentId=randomUUID();
 await store.locked(async root=>{await store.journal(root,daemon).begin({...record,runId:absentId,name:'lifeos-offline-'+createHash('sha256').update(pluginId).digest('hex').slice(0,32)+'-'+absentId.slice(0,12)});});
 const absent=await recoverLocalRun(absentId);assert.equal(absent.observation,'absent');assert.equal(absent.state,'uncertain');
 assert.equal((await store.readCurrent(absentId)).cleanupEvidence,undefined);
 console.log('OCI interrupted writer and real orphan recovery passed');
}finally{
 if(child.exitCode===null&&child.signalCode===null){const closed=once(child,'close');child.kill('SIGKILL');await closed;}
 // Isolated CI fixture, known exact ID and unique label.
 if(id&&call('ps','-aq','--no-trunc','--filter','label=lifeos.run='+runId)===id)call('rm','-f',id);
}
