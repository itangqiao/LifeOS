import { createHash,randomUUID } from 'node:crypto';
import { mkdir,lstat,realpath,readFile,writeFile,rename,rm,readdir } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { parseManifest,type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { planOfflineRuntime,type RuntimeApproval } from './runtime-policy.ts';
import { localApprovals,type ApprovalRecord,type RuntimeApprovals } from './runtime-approvals.ts';
import { FilesystemSupervisor } from './filesystem.ts';
import { withCatalogWriteLock } from './catalog-write-lock.ts';
import { RunReceipts } from './run-receipts.ts';
import { preflightManagedImage,runManagedOffline,type OfflineResult } from './oci-adapter.ts';
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const key=(id:string)=>{
 if(typeof id!=='string'||id.length>96||id!==id.trim()||!/^managed\.[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(id))throw Error('managed plugin ID required');
 return createHash('sha256').update(id).digest('hex');
};
export type ManagedTool={schema:1;installationId:string;manifest:PluginManifest;approval:RuntimeApproval;approvalId:string;enabled:boolean;updatedAt:string;stateVersion:string};
type Dependencies={
 approvals:Pick<RuntimeApprovals,'withApproved'|'withRevokedOrMissing'>;
 preflight:(image:string)=>Promise<string>;
 run:(manifest:PluginManifest,approval:RuntimeApproval,approvalId:string)=>Promise<OfflineResult>;
 assertNoUnresolved:(id:string)=>Promise<void>;
 assertNoStaticCollision?:(id:string)=>Promise<void>;
 // Explicit for isolated test/embedding stores; local factory always configures it.
 coordinationRoot?:string;
};
function admitted(manifest:unknown,approval:unknown){
 const m=parseManifest(manifest),p=planOfflineRuntime(m,approval);key(m.id);
 if(m.kind!=='tool'||m.parent||m.dependencies.length)throw Error('managed profile currently supports independent offline tools only');
 return {manifest:m,approval:{pluginId:p.pluginId,version:p.version,image:p.image,profile:'offline-tool-v1'} as RuntimeApproval};
}
function validate(v:unknown):ManagedTool{
 const r=v as ManagedTool;
 if(!r||r.schema!==1||typeof r.installationId!=='string'||!uuid.test(r.installationId)||typeof r.approvalId!=='string'||!uuid.test(r.approvalId)||
 typeof r.stateVersion!=='string'||!uuid.test(r.stateVersion)||typeof r.enabled!=='boolean'||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))throw Error('invalid managed installation');
 const normalized=admitted(r.manifest,r.approval);
 return {...r,...normalized};
}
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
 private async read(root:string,id:string){
  const p=join(root,key(id)+'.json');let s;try{s=await lstat(p);}catch(e){if(missing(e))return null;throw e;}
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>65536)throw Error('unsafe managed receipt');
  const r=validate(JSON.parse(await readFile(p,'utf8')));if(r.manifest.id!==id)throw Error('managed owner mismatch');return r;
 }
 private async required(root:string,id:string){
  const r=await this.read(root,id);if(!r)throw Error('managed tool not installed');return r;
 }
 private async write(root:string,r:ManagedTool){
  const tmp=join(root,'.tmp-'+randomUUID());
  try{await writeFile(tmp,JSON.stringify(r),{flag:'wx',mode:0o600});await rename(tmp,join(root,key(r.manifest.id)+'.json'));}finally{await rm(tmp,{force:true});}
 }
 private match(r:ManagedTool,a:ApprovalRecord){if(r.approvalId!==a.approvalId)throw Error('managed installation approval changed; reinstall required');}
 async install(manifest:unknown,approval:unknown){
  const input=admitted(manifest,approval);
  return this.mutate(async root=>{
   if(await this.read(root,input.manifest.id))throw Error('managed tool already installed');
   await this.deps.assertNoStaticCollision?.(input.manifest.id);
   return this.deps.approvals.withApproved(input.manifest,input.approval,async a=>{
    await this.deps.assertNoUnresolved(input.manifest.id);
    await this.deps.preflight(input.approval.image);
    const r:ManagedTool={schema:1,...input,approvalId:a.approvalId,installationId:randomUUID(),enabled:false,updatedAt:new Date().toISOString(),stateVersion:randomUUID()};
    await this.write(root,r);return r;
   });
  });
 }
 private async readAll(root:string){
   const out:ManagedTool[]=[];
   for(const name of (await readdir(root)).sort()){
    if(name==='.lock'||/^\.tmp-[a-f0-9-]{36}$/.test(name))continue;
    if(!/^[a-f0-9]{64}\.json$/.test(name))throw Error('unexpected managed receipt');
    const p=join(root,name),s=await lstat(p);
    if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>65536)throw Error('unsafe managed receipt');
    const r=validate(JSON.parse(await readFile(p,'utf8')));
    if(key(r.manifest.id)+'.json'!==name)throw Error('managed owner mismatch');out.push(r);
   }return out;
 }
 async list(){return this.locked(root=>this.readAll(root));}
 async snapshot(){
  let s;try{s=await lstat(this.location);}catch(e){if(missing(e))return {records:[] as ManagedTool[],locked:false};throw e;}
  if(!s.isDirectory()||s.isSymbolicLink())throw Error('unsafe managed tool root');
  const root=await realpath(this.location),records=await this.readAll(root);
  let locked=false;try{const l=await lstat(join(root,'.lock'));if(!l.isDirectory()||l.isSymbolicLink())throw Error('unsafe managed lock');locked=true;}catch(e){if(!missing(e))throw e;}
  return {records,locked};
 }
 async setEnabled(id:string,enabled:boolean,token:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
   if(typeof enabled!=='boolean')throw Error('invalid managed state');
   const save=async()=>{
    if(r.enabled===enabled)return r;
    const next={...r,enabled,stateVersion:randomUUID(),updatedAt:new Date().toISOString()};await this.write(root,next);return next;
   };
   if(!enabled)return save();
   return this.deps.approvals.withApproved(r.manifest,r.approval,async a=>{this.match(r,a);await this.deps.assertNoUnresolved(id);return save();});
  });
 }
 async run(id:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);if(!r.enabled)throw Error('managed tool disabled');
   await this.deps.assertNoUnresolved(id);
   // The real adapter rechecks the exact approval under its own lock and the daemon baseline.
   return this.deps.run(r.manifest,r.approval,r.approvalId);
  });
 }
 async uninstall(id:string,token:string){
  return this.mutate(async root=>{
   const r=await this.required(root,id);if(r.stateVersion!==token)throw Error('stale managed state; refresh list');
   if(r.enabled)throw Error('disable managed tool before uninstall');
   return this.deps.approvals.withRevokedOrMissing(id,async()=>{
    await this.deps.assertNoUnresolved(id);
    await rm(join(root,key(id)+'.json'));
    return {id,removed:true,sharedImageRetained:true,auditRetained:true};
   });
  });
 }
}
export const localManagedTools=()=>{
 const staticRoot=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
 return new ManagedTools(process.env.LIFEOS_MANAGED_HOME??resolve('.lifeos/managed-tools'),{
 coordinationRoot:staticRoot,
 approvals:localApprovals(),preflight:preflightManagedImage,run:runManagedOffline,
 assertNoStaticCollision:async id=>{const plugins=await new FilesystemSupervisor(staticRoot).list();if(plugins.some(p=>p.id===id))throw Error('existing static plugin ID conflicts with managed installation');},
 assertNoUnresolved:async id=>{
  const store=new RunReceipts(process.env.LIFEOS_RUNTIME_HOME??resolve('.lifeos/runtime-runs'));
  await store.locked(async root=>{
   if((await store.list(root)).some(r=>r.pluginId===id&&r.state!=='cleaned'))throw Error('unresolved run receipt blocks managed lifecycle; inspect and recover first');
  });
 }
 });
};
