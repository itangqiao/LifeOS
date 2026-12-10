import { randomUUID } from 'node:crypto';
import { mkdir,lstat,realpath,readFile,writeFile,rename,rm } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { type RuntimeApproval } from './runtime-policy.ts';
import { localApprovals,type ApprovalRecord,type RuntimeApprovals } from './runtime-approvals.ts';
import { FilesystemSupervisor } from './filesystem.ts';
import { withCatalogWriteLock,requireRemovalScope,type RemovalScope } from './catalog-write-lock.ts';
import { assertJournalRemovalStep } from './catalog-removal-executor-policy.ts';
import { admitManagedTool,validateManagedReceipt,managedReceiptKey,readManagedRecords,managedCatalogRecords,type ManagedTool } from './managed-registry.ts';
import { assertSupportedCatalog,planCatalogWrite,type CatalogWriteRecord } from './catalog-write-plan.ts';
import { planCatalogActivation } from './catalog-activation.ts';
import { assertManagedCatalogAdmission } from './catalog-admission.ts';
import { assertNoDrainRequest,hasDrainRequest,requestDrainMarker,clearDrainMarker } from './managed-drain.ts';
export type { ManagedTool } from './managed-registry.ts';
import { RunReceipts,assertNoUnresolvedRuns,type RunReceipt,type ServiceRunBinding } from './run-receipts.ts';
import { preflightManagedImage,runManagedOffline,startManagedResidentService,type OfflineResult,type ResidentServiceResult } from './oci-adapter.ts';
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
type Dependencies={
 approvals:Pick<RuntimeApprovals,'withApproved'|'withRevokedOrMissing'>;
 preflight:(image:string)=>Promise<string>;
 run:(manifest:PluginManifest,approval:RuntimeApproval,approvalId:string,binding?:Pick<ServiceRunBinding,'installationId'|'stateVersion'>)=>Promise<OfflineResult>;
 startService?:(manifest:PluginManifest,approval:RuntimeApproval,approvalId:string,binding:Pick<ServiceRunBinding,'installationId'|'stateVersion'>)=>Promise<ResidentServiceResult>;
 assertNoUnresolved:(id:string)=>Promise<void>;
 observeRuns?:()=>Promise<{records:readonly RunReceipt[];locked:boolean}>;
 assertNoStaticCollision?:(id:string)=>Promise<void>;
 // Explicit for isolated test/embedding stores; local factory always configures it.
 coordinationRoot?:string;
};
export class ManagedTools{
 private location:string;
 private deps:Dependencies;
 constructor(root:string,deps:Dependencies){this.location=resolve(root);this.deps=deps;}
 private async locked<T>(fn:(root:string)=>Promise<T>){
  await mkdir(this.location,{recursive:true,mode:0o700});const s=await lstat(this.location);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe managed tool root');
  const root=await realpath(this.location),lock=join(root,'.lock');
  try{await mkdir(lock,{mode:0o700});}catch(e){if(missing(e)|| (e as NodeJS.ErrnoException).code==='EEXIST')throw Error('managed tools locked; stop active run or inspect stale lock');throw e;}
  try{return await fn(root);}finally{await rm(lock,{recursive:true,force:true});}
 }
 private mutate<T>(fn:(root:string)=>Promise<T>){
  const root=this.deps.coordinationRoot;
  return root===undefined?this.locked(fn):withCatalogWriteLock(root,()=>this.locked(fn));
 }
 private async catalog(root:string):Promise<CatalogWriteRecord[]>{
  const own=managedCatalogRecords(await readManagedRecords(root));
  const peer=this.deps.coordinationRoot===undefined?[]:await new FilesystemSupervisor(this.deps.coordinationRoot).catalogWriteRecords();
  const all=[...peer,...own];assertSupportedCatalog(all);return all;
 }
 private async read(root:string,id:string){
  const p=join(root,managedReceiptKey(id)+'.json');let s;try{s=await lstat(p);}catch(e){if(missing(e))return null;throw e;}
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>65536)throw Error('unsafe managed receipt');
  const r=validateManagedReceipt(JSON.parse(await readFile(p,'utf8')));if(r.manifest.id!==id)throw Error('managed owner mismatch');return r;
 }
 private async required(root:string,id:string){
  const r=await this.read(root,id);if(!r)throw Error('managed tool not installed');return r;
 }
 private async write(root:string,r:ManagedTool){
  const tmp=join(root,'.tmp-'+randomUUID());
  try{await writeFile(tmp,JSON.stringify(r),{flag:'wx',mode:0o600});await rename(tmp,join(root,managedReceiptKey(r.manifest.id)+'.json'));}finally{await rm(tmp,{force:true});}
 }
 private async observedRoot(){
  const s=await lstat(this.location);
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe managed tool root');
  return realpath(this.location);
 }
 private async saveEnabled(root:string,r:ManagedTool,enabled:boolean){
  if(r.enabled===enabled)return r;
  const next={...r,enabled,stateVersion:randomUUID(),updatedAt:new Date().toISOString()};
  await this.write(root,next);return next;
 }
 /** Request a drain even during an active writer. A stale revision can never
  * block a different installation/revision. No process-stop claim is made. */
 async requestDrain(id:string,token:string){
  const root=await this.observedRoot(),r=await this.required(root,id);
  if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
  if(!r.enabled)throw Error('managed tool already disabled');
  await requestDrainMarker(root,r);
  const current=await this.required(root,id);
  if(current.installationId!==r.installationId||current.stateVersion!==token)throw Error('stale managed drain request; refresh list');
  return {id,stateVersion:token,requested:true,stopped:false};
 }
 /** Advisory observation only. A clear snapshot never authorizes finalization. */
 async drainStatus(id:string){
  const root=await this.observedRoot(),r=await this.required(root,id);
  const requested=await hasDrainRequest(root,r);
  let managedLocked=false;
  try{const l=await lstat(join(root,'.lock'));if(!l.isDirectory()||l.isSymbolicLink())throw Error('unsafe managed lock');managedLocked=true;}catch(e){if(!missing(e))throw e;}
  const observed=await this.deps.observeRuns?.();
  const unresolvedRuns=(observed?.records??[]).filter(x=>x.pluginId===id&&x.state!=='cleaned').map(x=>({runId:x.runId,version:x.version,state:x.state}));
  const current=await this.required(root,id);
  if(current.installationId!==r.installationId||current.stateVersion!==r.stateVersion)throw Error('stale managed drain observation; refresh state');
  return {id,stateVersion:r.stateVersion,enabled:r.enabled,requested,managedLocked,
   runtimeLocked:observed?.locked??null,
   receiptObservation:!observed?'unavailable':observed.locked?'busy':unresolvedRuns.length?'unresolved':'clear',
   unresolvedRuns,advisory:true as const};
 }
 /** Wait-free finalization: existing writer locks reject active runs. Under
  * registry locks, verify the requested revision and authoritative receipts
  * before committing disabled intent. Clean the marker only after commit. */
 async finishDrain(id:string,token:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);
   if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
   if(!r.enabled||!await hasDrainRequest(root,r))throw Error('managed drain request required');
   planCatalogActivation(await this.catalog(root),{id,enabled:false,revision:r.installationId+':'+r.stateVersion});
   await this.deps.assertNoUnresolved(id);
   const record=await this.saveEnabled(root,r,false);
   await clearDrainMarker(root,r);
   return {record,receiptsClear:true};
  });
 }
 private match(r:ManagedTool,a:ApprovalRecord){if(r.approvalId!==a.approvalId)throw Error('managed installation approval changed; reinstall required');}
 async install(manifest:unknown,approval:unknown){
  const input=admitManagedTool(manifest,approval);
  return this.mutate(async root=>{
   if(await this.read(root,input.manifest.id))throw Error('managed tool already installed');
   await this.deps.assertNoStaticCollision?.(input.manifest.id);
   const catalog=await this.catalog(root);
   planCatalogWrite(catalog,{action:'install',source:'managed',manifest:input.manifest});
   // Prospective graph must satisfy the currently supported mixed profile.
   assertSupportedCatalog([...catalog,{manifest:input.manifest,source:'managed',revision:'prospective',desiredEnabled:false}]);
   return this.deps.approvals.withApproved(input.manifest,input.approval,async a=>{
    await this.deps.assertNoUnresolved(input.manifest.id);
    await this.deps.preflight(input.approval.image);
    const r:ManagedTool={schema:1,...input,approvalId:a.approvalId,installationId:randomUUID(),enabled:false,updatedAt:new Date().toISOString(),stateVersion:randomUUID()};
    await this.write(root,r);return r;
   });
  });
 }
 async list(){return this.locked(root=>readManagedRecords(root));}
 async snapshot(){
  let s;try{s=await lstat(this.location);}catch(e){if(missing(e))return {records:[] as ManagedTool[],locked:false,drainingIds:[] as string[]};throw e;}
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe managed tool root');
  const root=await realpath(this.location),records=await readManagedRecords(root);
  let locked=false;try{const l=await lstat(join(root,'.lock'));if(!l.isDirectory()||l.isSymbolicLink())throw Error('unsafe managed lock');locked=true;}catch(e){if(!missing(e))throw e;}
  const drainingIds:string[]=[];
  for(const r of records)if(await hasDrainRequest(root,r))drainingIds.push(r.manifest.id);
  return {records,locked,drainingIds};
 }
 async setEnabled(id:string,enabled:boolean,token:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
   if(typeof enabled!=='boolean')throw Error('invalid managed state');
   const catalog=await this.catalog(root);
   const revision=r.installationId+':'+r.stateVersion;
   const save=()=>this.saveEnabled(root,r,enabled);
   if(!enabled){
    planCatalogActivation(catalog,{id,enabled:false,revision});
    if(r.approval.profile==='offline-service-v1')await this.deps.assertNoUnresolved(id);
    // Preserve the existing emergency disable semantics for tools; pending receipts
    // still block any future re-enable. The old revision marker is obsolete.
    const record=await save();if(r.enabled)await clearDrainMarker(root,r);return record;
   }
   await assertNoDrainRequest(root,r);
   return this.deps.approvals.withApproved(r.manifest,r.approval,async a=>{
    this.match(r,a);await this.deps.assertNoUnresolved(id);
    assertManagedCatalogAdmission(catalog,r,a);
    await assertNoDrainRequest(root,r);
    return save();
   });
  });
 }
 async run(id:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);if(!r.enabled)throw Error('managed tool disabled');
   await assertNoDrainRequest(root,r);
   const catalog=await this.catalog(root);
   // The shared catalog lock freezes registry intent. Approval is independently
   // mutable, so the real adapter must reacquire and recheck before starting.
   await this.deps.approvals.withApproved(r.manifest,r.approval,async a=>{
    this.match(r,a);await this.deps.assertNoUnresolved(id);
    assertManagedCatalogAdmission(catalog,r,a);
   });
   // The final barrier check is the admission point. A later request treats
   // this invocation as in-flight; finishDrain cannot pass its writer lock.
   await assertNoDrainRequest(root,r);
   // Real execution reacquires approval and receipts, verifies daemon baseline.
   return this.deps.run(r.manifest,r.approval,r.approvalId,r.approval.profile==='offline-service-v1'?{installationId:r.installationId,stateVersion:r.stateVersion}:undefined);
  });
 }
 /** Explicit resident start. All graph/approval/receipt checks precede
  * creation. Adapter owns a durable pending receipt before releasing locks. */
 async startService(id:string,token:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);
   if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
   if(r.approval.profile!=='offline-service-v1'||!this.deps.startService)throw Error('resident service adapter required');
   if(!r.enabled)throw Error('managed service disabled');
   await assertNoDrainRequest(root,r);
   const catalog=await this.catalog(root);
   await this.deps.approvals.withApproved(r.manifest,r.approval,async a=>{
    this.match(r,a);await this.deps.assertNoUnresolved(id);
    assertManagedCatalogAdmission(catalog,r,a);
   });
   await assertNoDrainRequest(root,r);
   return this.deps.startService(r.manifest,r.approval,r.approvalId,{installationId:r.installationId,stateVersion:r.stateVersion});
  });
 }
 /** Preflight every managed target before publishing a joint journal. Actual
  * deletion repeats these checks under the same approval/receipt policy. */
 async preflightJournalRemoval(scope:RemovalScope,ids:readonly string[]){
  if(!this.deps.coordinationRoot)throw Error('paired managed registry required');
  await requireRemovalScope(this.deps.coordinationRoot,scope);
  return this.locked(async root=>{
   for(const id of ids){
    const r=await this.required(root,id);
    if(r.enabled)throw Error('disabled managed target required: '+id);
    await this.deps.approvals.withRevokedOrMissing(id,()=>this.deps.assertNoUnresolved(id));
   }
  });
 }
 async removeJournalStep(scope:RemovalScope,planHash:string,id:string):Promise<{id:string;sharedImageRetained:boolean;auditRetained:boolean}>{
  if(!this.deps.coordinationRoot)throw Error('paired managed registry required');
  const store=await requireRemovalScope(this.deps.coordinationRoot,scope);
  return this.locked(async root=>{
   const r=await this.required(root,id);
   assertJournalRemovalStep(await store.current(),planHash,await this.catalog(root),id,'managed');
   if(r.enabled)throw Error('disable managed tool before uninstall');
   return this.deps.approvals.withRevokedOrMissing(id,async()=>{
    await this.deps.assertNoUnresolved(id);
    await rm(join(root,managedReceiptKey(id)+'.json'));
    return {id,sharedImageRetained:true,auditRetained:true};
   });
  });
 }
 async uninstall(id:string,token:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
   if(r.enabled)throw Error('disable managed tool before uninstall');
   const plan=planCatalogWrite(await this.catalog(root),{action:'uninstall',id});
   if(plan.affected.length!==1||plan.affected[0]!==id)throw Error('cross-registry uninstall requires coordinated transaction');
   return this.deps.approvals.withRevokedOrMissing(id,async()=>{
    await this.deps.assertNoUnresolved(id);
    await rm(join(root,managedReceiptKey(id)+'.json'));
    return {id,removed:true,sharedImageRetained:true,auditRetained:true};
   });
  });
 }
}
export const localManagedTools=()=>{
 const staticRoot=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
 return new ManagedTools(process.env.LIFEOS_MANAGED_HOME??resolve('.lifeos/managed-tools'),{
 coordinationRoot:staticRoot,
 approvals:localApprovals(),preflight:preflightManagedImage,run:(m,a,id,binding)=>runManagedOffline(m,a,id,binding?60000:15000,binding),
 startService:startManagedResidentService,
 observeRuns:()=>new RunReceipts(process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs')).snapshot(),
 assertNoStaticCollision:async id=>{const plugins=await new FilesystemSupervisor(staticRoot).list();if(plugins.some(p=>p.id===id))throw Error('existing static plugin ID conflicts with managed installation');},
 assertNoUnresolved:async id=>{
  const store=new RunReceipts(process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs'));
  await store.locked(async root=>{
   assertNoUnresolvedRuns(await store.list(root),id);
  });
 }
 });
};
