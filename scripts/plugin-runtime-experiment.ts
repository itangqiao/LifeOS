import { lstat,readFile } from 'node:fs/promises';
import { runLocalOffline,listLocalRuns,recoverLocalRun,stopLocalRun,observeLocalServiceRun,stopLocalResidentService,probeLocalResidentService } from '../src/supervisor/oci-adapter.ts';
import { localApprovals } from '../src/supervisor/runtime-approvals.ts';
async function read(path:string){
 const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>65536)throw Error('invalid local operator input');
 return JSON.parse(await readFile(path,'utf8'));
}
async function main(){
 const args=process.argv.slice(2);
 const [manifest,approval,confirm,...rest]=args;
 if(manifest==='approvals'&&args.length===1){console.log(JSON.stringify(await localApprovals().list(),null,2));return;}
 if(manifest==='approve'&&approval&&confirm&&rest.length===1&&rest[0]==='--confirm-local-approval'){console.log(JSON.stringify(await localApprovals().approve(await read(approval),await read(confirm)),null,2));return;}
 if(manifest==='revoke'&&approval&&confirm==='--confirm-local-revoke'&&!rest.length){console.log(JSON.stringify(await localApprovals().revoke(approval),null,2));return;}
 if(manifest==='list'&&!approval){console.log(JSON.stringify(await listLocalRuns(),null,2));return;}
 if(manifest==='service-status'&&approval&&!confirm&&!rest.length){console.log(JSON.stringify(await observeLocalServiceRun(approval),null,2));return;}
 if(manifest==='probe-service'&&approval&&confirm&&rest.length===1&&rest[0]==='--confirm-local-probe'){console.log(JSON.stringify(await probeLocalResidentService(approval,confirm),null,2));return;}
 if(manifest==='stop-service'&&approval&&confirm==='--confirm-local-stop'&&!rest.length){const result=await stopLocalResidentService(approval);console.log(JSON.stringify(result,null,2));if(result.state!=='cleaned')process.exitCode=1;return;}
 if(manifest==='stop'&&approval&&confirm==='--confirm-local-stop'&&!rest.length){console.log(JSON.stringify(await stopLocalRun(approval),null,2));return;}
 if(manifest==='recover'&&approval&&confirm==='--confirm-local-recovery'&&!rest.length){console.log(JSON.stringify(await recoverLocalRun(approval),null,2));return;}
 if(!manifest||!approval||confirm!=='--confirm-local-experiment'||rest.length)throw Error('Usage: plugin:runtime-experiment <local-manifest.json> <operator-approval.json> --confirm-local-experiment');
 const result=await runLocalOffline(await read(manifest),await read(approval));
 console.log(JSON.stringify(result,null,2));if(result.exitCode!==0)process.exitCode=1;
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
