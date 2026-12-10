import {createHash,randomUUID} from 'node:crypto';
import {mkdir,lstat,realpath,readdir,readFile,writeFile,rename,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {parseManifest,resourceIdentity} from '../../packages/plugin-sdk/src/index.ts';
import {withCatalogWriteLock} from './catalog-write-lock.ts';
import {authorizeResourceAccess,type ResourceAuthority,type ResourceEvidence,type ResourceGrant,type ResourceOperation,type ResourcePrincipal} from './kernel-resource-access.ts';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const subject=/^[a-zA-Z0-9_-]{1,128}$/;
const plugin=/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;
const keyPattern=/^[a-z][a-z0-9-]{0,63}$/;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
const operations=['read','compare-and-swap'] as const;
const fields=['grantId','subjectId','pluginId','installationId','revision','manifestHash','identity','operations','state','expiresAt'];
const maxGrants=1000;
function validOperations(raw:unknown):raw is ResourceOperation[]{
 return Array.isArray(raw)&&raw.length>0&&raw.length<=operations.length&&raw.every(op=>operations.includes(op))&&new Set(raw).size===raw.length;
}
function parseGrant(raw:unknown):ResourceGrant{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==fields.length||fields.some(k=>!Object.hasOwn(raw,k)))throw Error('invalid resource grant record');
 const g=raw as ResourceGrant;
 if(typeof g.grantId!=='string'||!uuid.test(g.grantId)||typeof g.subjectId!=='string'||!subject.test(g.subjectId)||
 typeof g.pluginId!=='string'||g.pluginId.length>96||!plugin.test(g.pluginId)||typeof g.installationId!=='string'||!uuid.test(g.installationId)||
 typeof g.revision!=='string'||g.revision.length>256||!g.revision.startsWith(g.installationId+':')||g.revision.length<=37||
 typeof g.manifestHash!=='string'||!hex.test(g.manifestHash)||typeof g.identity!=='string'||!g.identity.startsWith(g.pluginId+':database:')||
 !keyPattern.test(g.identity.slice((g.pluginId+':database:').length))||
 !validOperations(g.operations)||!['approved','revoked'].includes(g.state)||!Number.isSafeInteger(g.expiresAt)||g.expiresAt<=0)throw Error('invalid resource grant record');
 return {...g,operations:[...g.operations]};
}
const slot=(g:Pick<ResourceGrant,'subjectId'|'pluginId'|'installationId'|'identity'>)=>JSON.stringify([g.subjectId,g.pluginId,g.installationId,g.identity]);
export type ResourceEvidenceProvider=(principal:Readonly<ResourcePrincipal>,key:string)=>Promise<Omit<ResourceEvidence,'grant'>>;
/** Persistent internal grant authority. All reads, approvals, revocations
 * and admitted callbacks share the canonical catalog write lock. The host
 * evidence provider MUST read authoritative state in that scope (not acquire
 * the outer lock again). No production provider or public grant API yet.
 * In-flight operations may finish after a lock-free emergency drain request;
 * ordinary lifecycle mutations and grant revocation fail fast while busy. */
export class PersistentResourceAuthority implements ResourceAuthority{
 private staticRoot:string;
 private evidence:ResourceEvidenceProvider;
 constructor(staticRoot:string,evidence:ResourceEvidenceProvider){this.staticRoot=resolve(staticRoot);this.evidence=evidence;}
 private async directory(create:boolean){
  const root=await realpath(this.staticRoot),dir=join(root,'.resource-grants');
  if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;});
  let s;try{s=await lstat(dir);}catch(e){if(missing(e))return null;throw e;}
  if(!s.isDirectory()||s.isSymbolicLink()||await realpath(dir)!==dir||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe resource grant directory');
  return dir;
 }
 private async records(dir:string|null){
  if(!dir)return [] as ResourceGrant[];
  const names=await readdir(dir);
  if(names.length>maxGrants)throw Error('resource grant capacity exceeded; inspect before maintenance');
  const records:ResourceGrant[]=[];
  const active=new Set<string>();
  for(const filename of names.sort()){
   if(!filename.endsWith('.json')||!uuid.test(filename.slice(0,-5)))throw Error('unexpected resource grant artifact; inspect before recovery');
   const path=join(dir,filename),s=await lstat(path);
   if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>8192||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe resource grant file');
   const g=parseGrant(JSON.parse(await readFile(path,'utf8')));
   if(g.grantId+'.json'!==filename)throw Error('resource grant identity mismatch');
   if(g.state==='approved'){if(active.has(slot(g)))throw Error('duplicate active resource grant');active.add(slot(g));}
   records.push(g);
  }
  return records;
 }
 private async save(dir:string,g:ResourceGrant){
  const temp=join(dir,'.tmp-'+randomUUID());
  try{await writeFile(temp,JSON.stringify(parseGrant(g)),{flag:'wx',mode:0o600});await rename(temp,join(dir,g.grantId+'.json'));}
  finally{await rm(temp,{force:true});}
 }
 /** Trusted operator entry. Requires exact current revision and confirmed
  * logical identity. An expired approval still requires explicit revoke;
  * revoked records remain as history, never silently replaced. */
 async approve(principal:ResourcePrincipal,key:string,requested:readonly ResourceOperation[],expiresAt:number,expectedRevision:string,confirmIdentity:string){
  const p=Object.freeze({...principal}),ops=[...requested];
  if(!validOperations(ops)||!keyPattern.test(key)||!Number.isSafeInteger(expiresAt)||expiresAt<=Date.now())throw Error('invalid resource grant request');
  return withCatalogWriteLock(this.staticRoot,async()=>{
   const e=await this.evidence(p,key),r=e.catalog.find(x=>x.manifest.id===p.pluginId);
   if(!r||r.revision!==expectedRevision)throw Error('stale resource approval revision');
   const m=parseManifest(r.manifest),resource=m.resources.find(x=>x.kind==='database'&&x.retention==='business'&&x.key===key);
   if(!resource)throw Error('owned database resource required');
   const identity=resourceIdentity(m.id,resource);
   if(identity!==confirmIdentity)throw Error('confirm exact resource identity');
   const g=parseGrant({grantId:randomUUID(),subjectId:p.subjectId,pluginId:p.pluginId,installationId:p.installationId,revision:r.revision,manifestHash:createHash('sha256').update(JSON.stringify(m)).digest('hex'),identity,operations:ops,state:'approved',expiresAt});
   // Enforce the same current lifecycle and grant policy as actual admission.
   for(const op of ops)authorizeResourceAccess(p,key,op,{...e,grant:g});
   const dir=(await this.directory(true))!,all=await this.records(dir);
   if(all.length>=maxGrants)throw Error('resource grant capacity exceeded');
   if(all.some(x=>x.state==='approved'&&slot(x)===slot(g)))throw Error('revoke existing resource grant before replacement');
   if(all.some(x=>x.grantId===g.grantId))throw Error('resource grant identity collision');
   await this.save(dir,g);return g;
  });
 }
 async revoke(grantId:string){
  if(typeof grantId!=='string'||!uuid.test(grantId))throw Error('invalid grant ID');
  return withCatalogWriteLock(this.staticRoot,async()=>{
   const dir=await this.directory(false),all=await this.records(dir);
   const g=all.find(x=>x.grantId===grantId);
   if(!dir||!g||g.state!=='approved')throw Error('active resource grant not found');
   const next:ResourceGrant={...g,state:'revoked'};
   await this.save(dir,next);return next;
  });
 }
 async list(){
  return withCatalogWriteLock(this.staticRoot,async()=>this.records(await this.directory(false)));
 }
 async withCurrent<T>(principal:ResourcePrincipal,key:string,run:(evidence:ResourceEvidence)=>Promise<T>):Promise<T>{
  const p=Object.freeze({...principal});
  if(!keyPattern.test(key))throw Error('invalid resource key');
  return withCatalogWriteLock(this.staticRoot,async()=>{
   const e=await this.evidence(p,key),all=await this.records(await this.directory(false));
   const grant=all.find(g=>g.state==='approved'&&g.subjectId===p.subjectId&&g.pluginId===p.pluginId&&g.installationId===p.installationId&&g.identity===p.pluginId+':database:'+key);
   // Overwrite any unexpected grant from provider; the persisted record
   // is the sole grant source. Authorization remains in the Broker.
   return run({...e,grant});
  });
 }
}
