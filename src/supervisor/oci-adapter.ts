import { spawn } from 'node:child_process';
import { randomUUID,createHash } from 'node:crypto';
import { parseManifest } from '../../packages/plugin-sdk/src/index.ts';
import { readManagedRecords,readManagedCatalogPeer } from './managed-registry.ts';
import { FilesystemSupervisor } from './filesystem.ts';
import { withCatalogWriteLock } from './catalog-write-lock.ts';
import { assertSupportedCatalog } from './catalog-write-plan.ts';
import { assertManagedCatalogAdmission } from './catalog-admission.ts';
import { assertSupportedServiceProbe,probeMemcachedVersion } from './resident-service-probe.ts';
import { hasDrainRequest,assertNoDrainRequest } from './managed-drain.ts';
import { mkdtemp,rm,stat,lstat,realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
import { RunReceipts,assertNoUnresolvedRuns,type RunJournal,type ServiceRunBinding } from './run-receipts.ts';
import { localApprovals } from './runtime-approvals.ts';
import { assertDaemonBaseline } from './daemon-policy.ts';
import { planOfflineRuntime } from './runtime-policy.ts';

export type CommandResult={code:number;stdout:string;stderr:string};
export type DockerCommand=(args:readonly string[],timeoutMs:number,maxBytes:number,input?:Buffer)=>Promise<CommandResult>;
const idPattern=/^sha256:[a-f0-9]{64}$/;
const containerId=/^[a-f0-9]{64}$/;
const LOG_LIMIT=64*1024;
const CONTROL_LIMIT=256*1024;
const CONTROL_TIMEOUT=10000;
export type OfflineResult={runId:string;exitCode:number;stdout:string;stderr:string;cleaned:true};
export type ResidentServiceResult={runId:string;containerId:string;mode:'resident';running:true;cleaned:false};
function checked(result:CommandResult,action:string){
 if(result.code!==0)throw Error(action+' failed (exit '+result.code+')');
 return result.stdout;
}
function single(text:string){
 const value=JSON.parse(text);if(!Array.isArray(value)||value.length!==1||!value[0]||typeof value[0]!=='object')throw Error('unexpected inspect response');
 return value[0];
}
export function inspectApprovedImage(text:string,expected:string){
 const i=single(text);
 if(typeof i.Id!=='string'||!idPattern.test(i.Id)||i.Os!=='linux'||!['amd64','arm64'].includes(i.Architecture)||
    !Array.isArray(i.RepoDigests)||!i.RepoDigests.some((d:unknown)=>typeof d==='string'&&(d===expected||(!d.split('@')[0].includes('/')&&'docker.io/library/'+d===expected)))||!i.Config||typeof i.Config!=='object')
   throw Error('image digest or platform mismatch');
 if(i.Config.Volumes!==null&&i.Config.Volumes!==undefined&&Object.keys(i.Config.Volumes).length)throw Error('image declares persistent volumes');
 if(!Array.isArray(i.Config.Entrypoint)&&!Array.isArray(i.Config.Cmd))throw Error('image has no declared command');
 return i.Id as string;
}
/** Fixed arguments; no shell, no inherited Docker context/proxy settings, bounded output. */
export function boundedDockerCommand(binary:string,socket:string,config:string):DockerCommand{
 return (args,timeoutMs,maxBytes,input)=>new Promise((resolve,reject)=>{
   if(input&&(!Buffer.isBuffer(input)||input.length>4096)){reject(Error('invalid Docker input'));return;}
   const child=spawn(binary,['--config',config,'--host','unix://'+socket,...args],{
     shell:false,stdio:[input?'pipe':'ignore','pipe','pipe'],env:{PATH:'/usr/local/bin:/usr/bin:/bin',HOME:config,NODE_ENV:'production'}
   });
   let bytes=0,reason='',out:Buffer[]=[],err:Buffer[]=[];
   const stop=(message:string)=>{if(!reason){reason=message;child.kill('SIGKILL');}};
   const timer=setTimeout(()=>stop('Docker command timed out'),timeoutMs);
   const add=(chunks:Buffer[],b:Buffer)=>{bytes+=b.length;if(bytes>maxBytes){stop('Docker output limit exceeded');return;}if(!reason)chunks.push(b);};
   child.stdout!.on('data',b=>add(out,b));child.stderr!.on('data',b=>add(err,b));
   if(input){child.stdin!.on('error',()=>stop('Docker input failed'));child.stdin!.end(input);}
   child.once('error',e=>{clearTimeout(timer);reject(e);});
   child.once('close',code=>{clearTimeout(timer);if(reason)reject(Error(reason));else resolve({code:code??1,stdout:Buffer.concat(out).toString('utf8'),stderr:Buffer.concat(err).toString('utf8')});});
 });
}
async function findOwned(command:DockerCommand,name:string,runId:string,binding?:ServiceRunBinding){
 const listed=checked(await command(['ps','-a','--no-trunc','--filter','label=lifeos.run='+runId,'--format','{{.ID}}'],CONTROL_TIMEOUT,CONTROL_LIMIT),'list owned containers').trim();
 if(!listed)return null;
 const ids=listed.split(/\r?\n/);
 if(ids.length!==1||!containerId.test(ids[0]))throw Error('unexpected owned container set; inspect manually');
 const reply=await command(['container','inspect',ids[0]],CONTROL_TIMEOUT,CONTROL_LIMIT);
 if(reply.code!==0){
  // The active writer may have removed the container between list and inspect.
  const again=checked(await command(['ps','-a','--no-trunc','--filter','label=lifeos.run='+runId,'--format','{{.ID}}'],CONTROL_TIMEOUT,CONTROL_LIMIT),'recheck owned containers').trim();
  if(!again)return null;
  throw Error('inspect owned container failed');
 }
 const inspect=single(reply.stdout);
 if(inspect.Id!==ids[0]||inspect.Name!=='/'+name||inspect.Config?.Labels?.['lifeos.run']!==runId)throw Error('container ownership mismatch; inspect manually');
 if(binding&&(inspect.Image!==binding.imageId||inspect.Config?.Labels?.['lifeos.service-instance']!==binding.installationId||inspect.Config?.Labels?.['lifeos.service-revision']!==binding.stateVersion))throw Error('service container binding mismatch; inspect manually');
 return {id:ids[0],state:inspect.State?.Status as unknown};
}
export type CleanupObservation={kind:'absent'}|{kind:'removed';containerId:string};
export async function removeOwned(command:DockerCommand,name:string,runId:string,binding?:ServiceRunBinding):Promise<CleanupObservation>{
 const owned=await findOwned(command,name,runId,binding);
 if(!owned)return {kind:'absent'};
 checked(await command(['container','rm','-f',owned.id],CONTROL_TIMEOUT,CONTROL_LIMIT),'remove owned container');
 const remaining=checked(await command(['ps','-a','--no-trunc','--filter','label=lifeos.run='+runId,'--format','{{.ID}}'],CONTROL_TIMEOUT,CONTROL_LIMIT),'verify cleanup').trim();
 if(remaining)throw Error('container cleanup incomplete');
 return {kind:'removed',containerId:owned.id};
}
export type StopObservation={runId:string;observed:'absent'|'exited'|'not-started';stopRequested:boolean};
/** Stop a currently running, ownership-checked container. Never remove it or write its receipt. */
export async function stopOwned(command:DockerCommand,name:string,runId:string,binding?:ServiceRunBinding):Promise<StopObservation>{
 const owned=await findOwned(command,name,runId,binding);
 if(!owned)return {runId,observed:'absent',stopRequested:false};
 if(owned.state==='created')return {runId,observed:'not-started',stopRequested:false};
 if(owned.state==='exited')return {runId,observed:'exited',stopRequested:false};
 if(owned.state!=='running')throw Error('unexpected container state; stop not attempted');
 const result=await command(['container','stop','--time','2',owned.id],CONTROL_TIMEOUT,CONTROL_LIMIT);
 const after=await findOwned(command,name,runId,binding);
 if(!after)return {runId,observed:'absent',stopRequested:true};
 if(after.id!==owned.id)throw Error('container identity changed during stop');
 if(after.state==='exited')return {runId,observed:'exited',stopRequested:true};
 throw Error('container stop unconfirmed (exit '+result.code+'); inspect locally');
}
/** Same strict isolation checks at launch and before a service operation. */
function assertIsolatedContainer(info:any,created:string,name:string,runId:string,imageId:string,serviceBinding?:ServiceRunBinding){
 const h=info.HostConfig,c=info.Config;
 if(info.Id!==created||info.Name!=='/'+name||info.Image!==imageId||c?.Labels?.['lifeos.run']!==runId||
     (serviceBinding&&(c?.Labels?.['lifeos.service-instance']!==serviceBinding.installationId||c?.Labels?.['lifeos.service-revision']!==serviceBinding.stateVersion))||
     c?.User!=='65532:65532'||c?.Healthcheck?.Test?.[0]!=='NONE'||h?.NetworkMode!=='none'||h?.IpcMode!=='none'||h?.ReadonlyRootfs!==true||
     h?.Privileged!==false||h?.Memory!==134217728||h?.MemorySwap!==134217728||h?.NanoCpus!==500000000||h?.PidsLimit!==64||
     !Array.isArray(h?.CapDrop)||!h.CapDrop.includes('ALL')||h?.CapAdd?.length||
     !Array.isArray(h?.SecurityOpt)||!h.SecurityOpt.some((s:string)=>s==='no-new-privileges'||s==='no-new-privileges:true')||
     h?.Binds?.length||Object.keys(h?.PortBindings??{}).length||h?.PublishAllPorts||h?.Devices?.length||h?.DeviceRequests?.length||
     h?.PidMode==='host'||h?.UTSMode==='host'||h?.LogConfig?.Type!=='none'||
     Object.keys(h?.Tmpfs??{}).length!==1||h.Tmpfs['/tmp']!=='rw,noexec,nosuid,nodev,size=16m'||
     !Array.isArray(info.Mounts)||info.Mounts.some((m:{Type?:string;Destination?:string})=>m.Type!=='tmpfs'||m.Destination!=='/tmp'))
     throw Error('created container does not match offline isolation policy');

}
/** Trusted operator experiment only. No Web route, no install/activation integration. */
async function executeIsolated(manifest:unknown,approval:unknown,command:DockerCommand,timeoutMs:number,journal?:RunJournal,approvalId?:string,binding?:Pick<ServiceRunBinding,'installationId'|'stateVersion'>,resident=false):Promise<OfflineResult|ResidentServiceResult>{
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>60000)throw Error('invalid execution timeout');
 const p=planOfflineRuntime(manifest,approval);
 if(p.profile==='offline-service-v1'&&(!journal||!approvalId||!binding))throw Error('managed service requires a bound durable run receipt');
 if(resident&&p.profile!=='offline-service-v1')throw Error('resident start requires offline service profile');
 if(p.profile!=='offline-service-v1'&&binding)throw Error('service binding requires service profile');
 const imageId=inspectApprovedImage(checked(await command(['image','inspect',p.image],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect image'),p.image);
 const runId=randomUUID(),name=p.containerName+'-'+runId.slice(0,12);
 const serviceBinding=binding?{...binding,manifestHash:createHash('sha256').update(JSON.stringify(parseManifest(manifest))).digest('hex'),imageId}:undefined;
 if(journal)await journal.begin({runId,pluginId:p.pluginId,version:p.version,image:p.image,name,...(approvalId===undefined?{}:{approvalId}),...(serviceBinding?{serviceBinding}:{}),...(resident?{resident:true as const}:{})});
 const flags=p.args.slice(1,-1).filter(a=>a!=='--rm'&&!a.startsWith('--name='));
 // Disable implicit image health checks and daemon-side logging. Output is captured via attach.
 let result:CommandResult|undefined,failure:unknown,createdConfirmed=false,verifiedExitCode:number|undefined;
 try{
   const created=checked(await command(['create',...flags,'--name='+name,'--label=lifeos.run='+runId,...(serviceBinding?['--label=lifeos.service-instance='+serviceBinding.installationId,'--label=lifeos.service-revision='+serviceBinding.stateVersion]:[]),'--no-healthcheck','--log-driver=none',...(resident?['--restart=no']:[]),imageId],CONTROL_TIMEOUT,CONTROL_LIMIT),'create container').trim();
   if(!containerId.test(created))throw Error('invalid created container ID');
   createdConfirmed=true;
   const info=single(checked(await command(['container','inspect',created],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect created container'));
   assertIsolatedContainer(info,created,name,runId,imageId,serviceBinding);
   const h=info.HostConfig;
   if(resident){
    // No attach process and no automatic restart. A durable pending receipt
    // already exists before Docker creates anything; only release the
    // caller's registry/approval/receipt locks after verified start.
    if(h?.RestartPolicy?.Name!=='no'&&h?.RestartPolicy?.Name!=='')throw Error('resident restart policy must be disabled');
    checked(await command(['start',created],CONTROL_TIMEOUT,CONTROL_LIMIT),'start resident service');
    const running=await findOwned(command,name,runId,serviceBinding);
    if(!running||running.id!==created||running.state!=='running')throw Error('resident service start unconfirmed');
    return {runId,containerId:created,mode:'resident',running:true,cleaned:false};
   }
   result=await command(['start','-a',created],timeoutMs,LOG_LIMIT);
   const exited=single(checked(await command(['container','inspect',created],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect exit state'));
   if(exited.Id!==created||exited.State?.Status!=='exited'||!Number.isInteger(exited.State?.ExitCode)||exited.State.ExitCode!==result.code)throw Error('container exit status unconfirmed');
   verifiedExitCode=exited.State.ExitCode;
 }catch(e){failure=e;}
 let cleanup:CleanupObservation;
 try{cleanup=await removeOwned(command,name,runId,serviceBinding);}catch(e){
   if(journal)await journal.finish(runId,'uncertain');
   throw Error('cleanup unconfirmed for run '+runId+'; inspect local Docker before retrying: '+(e instanceof Error?e.message:'unknown error'));
 }
 if(journal)await journal.finish(runId,createdConfirmed||cleanup.kind==='removed'?'cleaned':'uncertain',verifiedExitCode,cleanup.kind==='removed'?{source:'execution',containerId:cleanup.containerId}:undefined);
 if(failure)throw failure;
 if(!result)throw Error('execution returned no result');
 return {runId,exitCode:result.code,stdout:result.stdout,stderr:result.stderr,cleaned:true};
}
export async function executeOffline(manifest:unknown,approval:unknown,command:DockerCommand,timeoutMs=15000,journal?:RunJournal,approvalId?:string,binding?:Pick<ServiceRunBinding,'installationId'|'stateVersion'>):Promise<OfflineResult>{
 const result=await executeIsolated(manifest,approval,command,timeoutMs,journal,approvalId,binding);
 if(!result.cleaned)throw Error('unexpected resident result');
 return result;
}
export async function executeResidentService(manifest:unknown,approval:unknown,command:DockerCommand,journal:RunJournal,approvalId:string,binding:Pick<ServiceRunBinding,'installationId'|'stateVersion'>):Promise<ResidentServiceResult>{
 const result=await executeIsolated(manifest,approval,command,15000,journal,approvalId,binding,true);
 if(result.cleaned)throw Error('unexpected attached result');
 return result;
}
async function localCommand<T>(fn:(command:DockerCommand,daemon:string)=>Promise<T>){
 const binary=process.env.LIFEOS_DOCKER_BIN??'/usr/bin/docker';
 const socket=process.env.LIFEOS_DOCKER_SOCKET??'/var/run/docker.sock';
 if(!binary.startsWith('/')||!socket.startsWith('/')||/[\r\n\0]/.test(binary+socket)||!(await stat(socket)).isSocket())throw Error('local Docker Unix socket required');
 const config=await mkdtemp(join(tmpdir(),'lifeos-docker-'));
 try{
  const command=boundedDockerCommand(binary,socket,config);
  const daemon=checked(await command(['info','--format','{{.ID}}'],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect local daemon').trim();
  if(!daemon||daemon.length>256||/[\r\n]/.test(daemon))throw Error('invalid daemon identity');
  return await fn(command,daemon);
 }finally{await rm(config,{recursive:true,force:true});}
}
const receipts=()=>new RunReceipts(process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs'));
async function checkManagedDaemon(command:DockerCommand){
 const raw=checked(await command(['info','--format','{{json .}}'],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect daemon baseline');
 assertDaemonBaseline(JSON.parse(raw));
}
export async function preflightManagedImage(image:string){
 return localCommand(async command=>{
  await checkManagedDaemon(command);
  return inspectApprovedImage(checked(await command(['image','inspect',image],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect image'),image);
 });
}
async function admittedRun(manifest:unknown,approval:unknown,timeoutMs:number,expectedApprovalId?:string,binding?:Pick<ServiceRunBinding,'installationId'|'stateVersion'>){
 const store=receipts();
 return localApprovals().withApproved(manifest,approval,record=>{
  if(expectedApprovalId!==undefined&&record.approvalId!==expectedApprovalId)throw Error('managed installation approval changed; reinstall required');
  return store.locked(async root=>{
   // Recheck receipts inside the actual execution lock, before Docker is called.
   if(expectedApprovalId!==undefined)assertNoUnresolvedRuns(await store.list(root),record.approval.pluginId);
   return localCommand(async(command,daemon)=>{
    if(expectedApprovalId!==undefined)await checkManagedDaemon(command);
    return executeOffline(manifest,record.approval,command,timeoutMs,store.journal(root,daemon),record.approvalId,binding);
   });
  });
 });
}
export async function runLocalOffline(manifest:unknown,approval:unknown,timeoutMs=15000){
 if(planOfflineRuntime(manifest,approval).pluginId.startsWith('managed.'))throw Error('managed tools require the managed lifecycle command');
 return admittedRun(manifest,approval,timeoutMs);
}
/** Internal entrypoint called under the managed installation lock. */
export async function runManagedOffline(manifest:unknown,approval:unknown,approvalId:string,timeoutMs=15000,binding?:Pick<ServiceRunBinding,'installationId'|'stateVersion'>){
 if(!planOfflineRuntime(manifest,approval).pluginId.startsWith('managed.')||!approvalId)throw Error('managed installation required');
 return admittedRun(manifest,approval,timeoutMs,approvalId,binding);
}
/** Internal detached service entry, called under managed lifecycle lock.
 * Approval + receipts stay locked through the actual start, then release;
 * the durable pending receipt prevents a duplicate run or removal. */
export async function startManagedResidentService(manifest:unknown,approval:unknown,approvalId:string,binding:Pick<ServiceRunBinding,'installationId'|'stateVersion'>){
 const plan=planOfflineRuntime(manifest,approval);
 if(plan.profile!=='offline-service-v1'||!approvalId)throw Error('managed service approval required');
 const store=receipts();
 return localApprovals().withApproved(manifest,approval,record=>{
  if(record.approvalId!==approvalId)throw Error('managed installation approval changed; reinstall required');
  return store.locked(async root=>{
   assertNoUnresolvedRuns(await store.list(root),plan.pluginId);
   return localCommand(async(command,daemon)=>{
    await checkManagedDaemon(command);
    return executeResidentService(manifest,record.approval,command,store.journal(root,daemon),record.approvalId,binding);
   });
  });
 });
}
/** Explicit local stop can coexist with the active writer; writer owns final cleanup and receipt. */
export async function stopLocalRun(id:string){
 const r=await receipts().readCurrent(id);
 if(r.resident===true)throw Error('resident service requires stop-service');
 if(r.state!=='pending')throw Error('only a pending run can be stopped; use recovery for uncertain receipts');
 return localCommand(async(command,daemon)=>{
  if(r.daemon!==daemon)throw Error('runtime daemon mismatch; stop refused');
  return stopOwned(command,r.name,r.runId,r.serviceBinding);
 });
}
export async function listLocalRuns(){
 const store=receipts();return store.locked(root=>store.list(root));
}
/** Explicit operator recovery only. A daemon may complete a lost create later, so keep uncertain records. */
export async function recoverLocalRun(id:string){
 const store=receipts();
 return store.locked(async root=>{
  const r=await store.read(root,id);
  return localCommand(async(command,daemon)=>{
   if(r.daemon!==daemon)throw Error('runtime daemon mismatch; recovery refused');
   const cleanup=await removeOwned(command,r.name,r.runId,r.serviceBinding);
   // One create attempt per unique run ID. A verified removal is affirmative
   // evidence of its completion; mere absence after a lost reply is not.
   const state=r.state==='cleaned'||cleanup.kind==='removed'?'cleaned':'uncertain';
   await store.journal(root,daemon).finish(id,state,undefined,cleanup.kind==='removed'?{source:'recovery',containerId:cleanup.containerId}:undefined);
   return {runId:id,currentlyAbsent:true,state,observation:cleanup.kind};
  });
 });
}

/** A fresh daemon observation for a specific durable service invocation.
 * This is liveness evidence only; it never grants a database capability,
 * issues a bearer credential or claims application-level readiness. */
export async function observeLocalServiceRun(id:string){
 const store=receipts(),r=await store.readCurrent(id),b=r.serviceBinding;
 if(!b)throw Error('bound service receipt required');
 const inactive=(reason:string)=>({runId:id,pluginId:r.pluginId,installationId:b.installationId,stateVersion:b.stateVersion,running:false,reason,advisory:true as const});
 if(r.state!=='pending')return inactive(r.state);
 const requested=resolve(process.env.LIFEOS_MANAGED_HOME??'.lifeos/managed-tools'),stat=await lstat(requested);
 if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('unsafe managed tool root');
 const root=await realpath(requested);
 async function current(){
  const records=await readManagedRecords(root),m=records.find(x=>x.manifest.id===r.pluginId);
  if(!m||!m.enabled||m.installationId!==b!.installationId||m.stateVersion!==b!.stateVersion||m.approvalId!==r.approvalId||m.approval.profile!=='offline-service-v1'||m.approval.image!==r.image||
   createHash('sha256').update(JSON.stringify(parseManifest(m.manifest))).digest('hex')!==b!.manifestHash)return false;
  if(await hasDrainRequest(root,m))return false;
  const a=(await localApprovals().snapshot()).records.find(x=>x.approval.pluginId===r.pluginId);
  if(!a||a.state!=='approved'||a.approvalId!==r.approvalId||a.manifestHash!==b!.manifestHash||a.approval.profile!=='offline-service-v1'||a.approval.image!==r.image||a.approval.version!==r.version)return false;
  const observed=await store.readCurrent(id);
  return observed.state==='pending'&&JSON.stringify(observed.serviceBinding)===JSON.stringify(b)&&observed.daemon===r.daemon;
 }
 if(!await current())return inactive('lifecycle-changed-or-draining');
 return localCommand(async(command,daemon)=>{
  if(daemon!==r.daemon)throw Error('runtime daemon mismatch; observation refused');
  const owned=await findOwned(command,r.name,id,b);
  if(!owned||owned.state!=='running')return inactive('container-not-running');
  const info=single(checked(await command(['container','inspect',owned.id],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect live service'));
  if(info.Id!==owned.id||info.Name!=='/'+r.name||info.Image!==b.imageId||info.Config?.Labels?.['lifeos.run']!==id||
   info.Config?.Labels?.['lifeos.service-instance']!==b.installationId||info.Config?.Labels?.['lifeos.service-revision']!==b.stateVersion)throw Error('service container binding mismatch');
  if(info.State?.Running!==true||info.State?.Status!=='running'||!await current())return inactive('lifecycle-changed-or-not-running');
  return {runId:id,pluginId:r.pluginId,installationId:b.installationId,stateVersion:b.stateVersion,running:true,containerId:owned.id,observedAt:new Date().toISOString(),advisory:true as const};
 });
}

/** Stop and finalize a detached service, including one left after launcher
 * exit. No approval is required to stop. Under the receipt lock, validate
 * the daemon and bound container before stopping or removing anything.
 * Absence alone is not affirmative cleanup; leave uncertain for inspection. */
export async function stopLocalResidentService(id:string){
 const store=receipts();
 return store.locked(async root=>{
  const r=await store.read(root,id);
  if(r.resident!==true||!r.serviceBinding)throw Error('resident service receipt required');
  if(r.state==='cleaned')return {runId:id,state:'cleaned' as const,alreadyCleaned:true};
  return localCommand(async(command,daemon)=>{
   if(r.daemon!==daemon)throw Error('runtime daemon mismatch; stop refused');
   try{
    await stopOwned(command,r.name,r.runId,r.serviceBinding);
    const cleanup=await removeOwned(command,r.name,r.runId,r.serviceBinding);
    const state=cleanup.kind==='removed'?'cleaned':'uncertain';
    await store.journal(root,daemon).finish(id,state,undefined,cleanup.kind==='removed'?{source:'recovery',containerId:cleanup.containerId}:undefined);
    return {runId:id,state,alreadyCleaned:false};
   }catch(e){
    await store.journal(root,daemon).finish(id,'uncertain');
    throw e;
   }
  });
 });
}

/** Scoped host-initiated service operation. This is deliberately a single
 * bounded read-only protocol adapter, not a general exec/proxy API. No
 * bearer token or Docker command is handed to a caller. Current catalog,
 * installation approval and runtime receipt locks are held through the
 * protocol exchange; emergency drain may race, so recheck before returning.
 * Host administrator and daemon remain trusted. A process can die at any
 * instant; result only establishes successful protocol exchange at observation.
 */
export async function probeLocalResidentService(id:string,expectedStateVersion:string){
 const staticRoot=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store'),managedRoot=resolve(process.env.LIFEOS_MANAGED_HOME??'.lifeos/managed-tools'),store=receipts();
 return withCatalogWriteLock(staticRoot,async()=>{
  const initial=await store.readCurrent(id),b=initial.serviceBinding;
  if(initial.resident!==true||initial.state!=='pending'||!b)throw Error('pending resident service receipt required');
  if(b.stateVersion!==expectedStateVersion)throw Error('stale service runtime revision');
  assertSupportedServiceProbe(initial.image);
  const stat=await lstat(managedRoot);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('unsafe managed tool root');
  const root=await realpath(managedRoot);
  const catalog=[...await new FilesystemSupervisor(staticRoot,managedRoot).catalogWriteRecords(),...await readManagedCatalogPeer(managedRoot)];
  assertSupportedCatalog(catalog);
  const m=(await readManagedRecords(root)).find(r=>r.manifest.id===initial.pluginId);
  if(!m||!m.enabled||m.installationId!==b.installationId||m.stateVersion!==b.stateVersion||m.approvalId!==initial.approvalId||m.approval.profile!=='offline-service-v1'||m.approval.image!==initial.image||m.manifest.version!==initial.version||
   createHash('sha256').update(JSON.stringify(parseManifest(m.manifest))).digest('hex')!==b.manifestHash)throw Error('resident service installation binding mismatch');
  await assertNoDrainRequest(root,m);
  return localApprovals().withApproved(m.manifest,m.approval,a=>{
   assertManagedCatalogAdmission(catalog,m,a);
   return store.locked(async runtime=>{
    const current=await store.read(runtime,id);
    if(JSON.stringify(current)!==JSON.stringify(initial))throw Error('resident service receipt changed');
    const unresolved=(await store.list(runtime)).filter(r=>r.pluginId===initial.pluginId&&r.state!=='cleaned');
    if(unresolved.length!==1||unresolved[0].runId!==id)throw Error('ambiguous resident service receipt');
    return localCommand(async(command,daemon)=>{
     if(daemon!==current.daemon)throw Error('runtime daemon mismatch; probe refused');
     await checkManagedDaemon(command);
     const owned=await findOwned(command,current.name,id,b);
     if(!owned||owned.state!=='running')throw Error('resident service not running');
     async function inspectRunning(){
      const info=single(checked(await command(['container','inspect',owned!.id],CONTROL_TIMEOUT,CONTROL_LIMIT),'inspect live service'));
      assertIsolatedContainer(info,owned!.id,current.name,id,b!.imageId,b);
      if(info.State?.Running!==true||info.State?.Status!=='running'||info.State?.Restarting===true||typeof info.State?.StartedAt!=='string'||!Number.isFinite(Date.parse(info.State.StartedAt))||
       !Number.isInteger(info.RestartCount)||info.RestartCount!==0||(info.HostConfig?.RestartPolicy?.Name!=='no'&&info.HostConfig?.RestartPolicy?.Name!==''))throw Error('resident service running state unconfirmed');
      return info.State.StartedAt as string;
     }
     const startedAt=await inspectRunning();
     await assertNoDrainRequest(root,m);
     const result=await probeMemcachedVersion(command,current.image,owned.id);
     if(await inspectRunning()!==startedAt)throw Error('resident service process identity changed');
     await assertNoDrainRequest(root,m);
     return {runId:id,pluginId:m.manifest.id,installationId:b.installationId,stateVersion:b.stateVersion,...result,observedAt:new Date().toISOString()};
    });
   });
  });
 });
}
