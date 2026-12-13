import {verifyLegacyInstallation,stageLegacyUi} from '../builtin-ui/legacy-trust.ts';
import {policy} from '../builtin-ui/policy.ts';
import {verified} from '../builtin-ui/stage.ts';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { parseManifest, validateManifestSet, type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { decodePackage, safePayloadPath, LIMITS } from '../../packages/plugin-sdk/src/package.ts';
import {releaseDataBinding} from './data-owner.ts';
import { recoverTransactions, transact } from './transactions.ts';
import { CATALOG_WRITE_LOCK_NAME,withCatalogWriteLock,requireRemovalScope,type RemovalScope } from './catalog-write-lock.ts';
import {assertNoPendingRemoval} from './catalog-removal-store.ts';
import { assertJournalRemovalStep } from './catalog-removal-executor-policy.ts';
import { assertSupportedCatalog,planCatalogWrite,type CatalogWriteRecord } from './catalog-write-plan.ts';
import { readManagedCatalogPeer } from './managed-registry.ts';
import { planCatalogActivation } from './catalog-activation.ts';
import { RunReceipts,assertNoUnresolvedRuns } from './run-receipts.ts';
import { acquireStaticStoreLock } from './static-store-lock.ts';

import {assertReadingRuntimeIdle,builtinPipe,openReadingRuntime,type ReadingRuntimeSnapshot} from './builtin-pipe.mjs';
import {readingPackage,stageBuiltinReading,ReadingRuntimeUnavailable} from './builtin-registration.ts';
export {ReadingRuntimeUnavailable};

type Receipt={manifest:PluginManifest; installation:string; desiredEnabled:boolean; stateVersion:string};
export type PluginStatus={manifest:PluginManifest; activationRevision?:string; desiredEnabled:boolean; effective:boolean; blockedBy:string[]};
export type ActivationSnapshot={plugins:PluginManifest[]; statuses:PluginStatus[]; token:string};
export class BuiltinUiRepairConflict extends Error{
  constructor(message='无法安全补齐插件界面。请保留安装与待保存结果，检查受信安装包和插件状态后重试。'){super(message);}
}
function activationKey({manifest,installation,stateVersion}:Receipt){
 return createHash('sha256').update(JSON.stringify(['activation-v1',manifest.id,installation,stateVersion])).digest('hex');
}
function snapshot(records:Receipt[]):ActivationSnapshot{
 const ordered=validateManifestSet(records.map(r=>r.manifest));
 const byId=new Map(records.map(r=>[r.manifest.id,r])),states=new Map<string,PluginStatus>();
 for(const m of ordered){
   const blockedBy=[...(m.parent?[m.parent]:[]),...m.dependencies.map(d=>d.id)].filter(id=>!states.get(id)?.effective);
   const record=byId.get(m.id)!,{desiredEnabled}=record;
   // Equality-only UI key. Never a write token, installation ID or data owner.
   const activationRevision=activationKey(record);
   states.set(m.id,{manifest:m,activationRevision,desiredEnabled,effective:desiredEnabled&&blockedBy.length===0,blockedBy});
 }
 return {plugins:records.map(r=>r.manifest),statuses:[...states.values()],token:createHash('sha256').update(JSON.stringify(records)).digest('hex')};
}
export type UninstallPlan={id:string; affected:string[]; blockers:string[]; businessData:string[]; token:string};
type Decision={token:string; data:'keep'|'purge'; confirmPurge?:string};
export class ReadingLifecycleConflict extends Error{
  constructor(message='请先取消知识精读转写，或确认进程停止后恢复任务；若有待保存结果，请先保存。'){super(message);}
}

const key=(id:string)=>createHash('sha256').update(id).digest('hex');
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
async function exists(p:string){try{await lstat(p);return true;}catch(e){if(missing(e))return false;throw e;}}
async function directory(p:string){const st=await lstat(p);if(!st.isDirectory()||st.isSymbolicLink()||await realpath(p)!==p)throw Error('unsafe directory: '+p);}
async function json(p:string):Promise<unknown>{
  const st=await lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>256*1024)throw Error('unsafe metadata');
  return JSON.parse(await readFile(p,'utf8'));
}
async function writeJson(p:string,v:unknown){await writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});}
function supported(m:PluginManifest){
  // Phase 1 is deliberately storage-only; refuse unsupported executable/capability/database claims.
  if(!['native','composite'].includes(m.kind)||m.entrypoints.service||m.capabilities.length||
    m.resources.some(r=>!['file','cache','config'].includes(r.kind)))throw Error('unsupported runtime, capability or resource in filesystem phase');
  if(m.kind==='native'&&!m.entrypoints.ui?.endsWith('.html'))throw Error('static HTML entrypoint required');
}
function business(m:PluginManifest){return m.resources.filter(r=>r.retention==='business');}
function signature(m:PluginManifest){return JSON.stringify({id:m.id,version:m.version,resources:business(m).map(r=>r.kind+':'+r.key).sort()});}

/** Local owner-controlled store. Cooperating CLI operations use an exclusive filesystem lock.
 * A crash can leave a lock; after an operator verifies no process owns it,
 * journal recovery runs automatically under the next acquired lock.
 * Static HTML is read for preview; no plugin code is executed.
 */
export class FilesystemSupervisor{
  private location:string;
  private managedRoot:string|undefined;
  private runtimeRoot:string|undefined;
  private readonly staticLockWaitMs:number;
  constructor(root:string,managedRoot?:string,runtimeRoot?:string,staticLockWaitMs=0){
    if(!Number.isInteger(staticLockWaitMs)||staticLockWaitMs<0||staticLockWaitMs>1000)throw Error('invalid static store lock wait');
    this.staticLockWaitMs=staticLockWaitMs;
    this.location=resolve(root);
    // Custom stores used by tests/embedders remain isolated unless explicitly paired.
    const configured=resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
    this.managedRoot=managedRoot??(this.location===configured?resolve(process.env.LIFEOS_MANAGED_HOME??'.lifeos/managed-tools'):undefined);
    this.runtimeRoot=runtimeRoot??(this.location===configured?resolve(process.env.LIFEOS_RUNTIME_HOME??'.lifeos/runtime-runs'):undefined);
  }
  private async run<T>(fn:(root:string)=>Promise<T>):Promise<T>{
    await mkdir(this.location,{recursive:true,mode:0o700});
    if(!(await lstat(this.location)).isDirectory())throw Error('unsafe store root');
    const root=await realpath(this.location);
    const lock=join(root,'.lock');
    await acquireStaticStoreLock(lock,this.staticLockWaitMs);
    try{
      for(const name of ['installed','business','transactions']){
        const p=join(root,name);await mkdir(p,{recursive:true,mode:0o700});await directory(p);
      }
      await recoverTransactions(root);
      return await fn(root);
    }finally{await rm(lock,{recursive:true,force:true});}
  }
  private mutate<T>(fn:(root:string,all:CatalogWriteRecord[],records:Receipt[])=>Promise<T>){
    return withCatalogWriteLock(this.location,async()=>{
      const peer=this.managedRoot===undefined?[]:await readManagedCatalogPeer(this.managedRoot);
      return this.run(async root=>{
        const records=await this.receipts(root),all=[...this.project(records),...peer];
        assertSupportedCatalog(all);
        return fn(root,all,records);
      });
    });
  }
  // Caller holds the same catalog lock as reading task admission. An existing
  // lock can own a live child, terminal cleanup, or a retained save checkpoint.
  // Do not wait for finalization here: it also needs the catalog lock.
  private async assertReadingLifecycleIdle(root:string,id:string){
    if(id!=='knowledge.reading')return;
    const runtime=join(root,'installed',key(id),'runtime');
    if(await exists(runtime)){
      await directory(runtime);
      try{await assertReadingRuntimeIdle(runtime);}catch{throw new ReadingLifecycleConflict();}
    }
    const base=join(root,'business',key(id));
    const notes=join(base,'notes'),transcriptions=join(notes,'transcriptions');
    for(const path of [base,notes,transcriptions]){
      if(!await exists(path))return;
      await directory(path);
    }
    if(await exists(join(transcriptions,'active.lock')))throw new ReadingLifecycleConflict();
    // Restoring a partial backup can strand a result without its lock.
    // Check only task workspaces, not historical receipts or archive content.
    const work=join(transcriptions,'work');
    if(!await exists(work))return;
    await directory(work);
    for(const task of await readdir(work)){
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(task))continue;
      const workspace=join(work,task);
      await directory(workspace);
      if(await exists(join(workspace,'pending-save.json')))
        throw new ReadingLifecycleConflict('发现待保存的转写结果，但任务锁缺失。请保留工作目录并人工检查任务归属，不要清除数据。');
    }
  }
  // Fixed host operation under the same locks as activation and removal.
  withReadingNotes<T>(fn:(directory:string,revision:string,openRuntime:(expectedRevision:string,recovery?:boolean)=>Promise<ReadingRuntimeSnapshot>)=>Promise<T>){
    return this.mutate(async(root,all,records)=>{
      const row=all.find(r=>r.source==='static'&&r.manifest.id==='knowledge.reading');
      const m=row?.manifest, resource=m?.resources[0];
      if(!row?.desiredEnabled||!m||m.kind!=='native'||m.version!=='0.1.0'||m.parent||
         m.dependencies.length||m.capabilities.length||m.entrypoints.ui!=='dist/index.html'||
         m.resources.length!==1||resource?.kind!=='file'||resource.key!=='notes'||resource.retention!=='business')
        throw Error('reading installation inactive');
      await this.checkRetainedBusiness(root,records.find(r=>r.manifest.id===m.id)!);
      const notes=join(root,'business',key(m.id),'notes');
      for(const path of [dirname(dirname(notes)),dirname(notes),notes]){
        await directory(path);
        const stat=await lstat(path);
        if((stat.mode&0o077)||(process.getuid&&stat.uid!==process.getuid()))throw Error('unsafe reading directory');
      }
      let locked=true;
      try{
        return await fn(notes,row.revision,async (expectedRevision,recovery=false)=>{
          if(!locked||expectedRevision!==row.revision)throw new ReadingRuntimeUnavailable();
          try{
            const runtime=join(root,'installed',key(m.id),'runtime');
            if(recovery!==true)await assertReadingRuntimeIdle(runtime);
            return await openReadingRuntime(runtime,row.revision);
          }catch{throw new ReadingRuntimeUnavailable();}
        });
      }finally{locked=false;}
    });
  }
  /** Fixed first-party family archive, compatible with the already installed
   * stateless 0.1.0 manifest. Register its host-owned directory in the same
   * business area and ownership format used by keep/purge transactions.
   * The callback is trusted server code, never a plugin/HTTP-supplied function. */
  withFamilyBusiness<T>(fn:(context:{revision:string;directory:string|null;ensure:()=>Promise<string>})=>Promise<T>){
    return this.mutate(async (root,all)=>{
      const row=all.find(r=>r.source==='static'&&r.manifest.id==='family.graph');
      const m=row?.manifest;
      if(!row||!row.desiredEnabled||!m||m.kind!=='native'||m.version!=='0.1.0'||m.parent||m.dependencies.length||m.capabilities.length||m.resources.length||m.entrypoints.ui!=='dist/index.html')throw Error('family installation inactive');
      const id=key('family.graph'),parent=join(root,'business'),data=join(parent,id);
      const privateDir=async(p:string)=>{
        await directory(p);const st=await lstat(p);
        if((st.mode&0o077)!==0||(typeof process.getuid==='function'&&st.uid!==process.getuid()))throw Error('unsafe private family directory');
      };
      await privateDir(parent);
      const check=async()=>{
        await privateDir(data);
        const owner=join(data,'owner.json'),st=await lstat(owner);
        if((st.mode&0o077)!==0||(typeof process.getuid==='function'&&st.uid!==process.getuid())||(await json(owner) as {signature?:string}).signature!==signature(m))throw Error('family data ownership mismatch');
        return data;
      };
      const present=await exists(data)?await check():null;
      let current=present;
      const ensure=async()=>{
        if(current)return check();
        await transact(root,'install',[{area:'business',key:id}],async stage=>{
          const staged=join(stage,'business-'+id);await mkdir(staged,{mode:0o700});
          await writeJson(join(staged,'owner.json'),{signature:signature(m)});
        });
        current=await check();return current;
      };
      return fn({revision:row.revision,directory:present,ensure});
    });
  }
  private project(records:Receipt[]):CatalogWriteRecord[]{
    return records.map(r=>({manifest:r.manifest,source:'static',revision:r.installation+':'+r.stateVersion,desiredEnabled:r.desiredEnabled}));
  }
  /** Internal authoritative revision read; callers coordinating writes own the outer lock. */
  catalogWriteRecords(){return this.run(async root=>this.project(await this.receipts(root)));}
  private async receipts(root:string):Promise<Receipt[]>{
    const list:Receipt[]=[];
    for(const name of (await readdir(join(root,'installed'))).sort()){
      if(!/^[a-f0-9]{64}$/.test(name))throw Error('unexpected installation directory');
      const p=join(root,'installed',name);await directory(p);
      const r=await json(join(p,'receipt.json')) as Receipt;
      const manifest=parseManifest(r.manifest);
      if(key(manifest.id)!==name||typeof r.installation!=='string'||!/^[a-f0-9-]{36}$/.test(r.installation))throw Error('invalid installation receipt');
      if(r.desiredEnabled!==undefined&&typeof r.desiredEnabled!=='boolean')throw Error('invalid activation state');
      if(r.stateVersion!==undefined&&(typeof r.stateVersion!=='string'||! /^[a-f0-9-]{36}$/.test(r.stateVersion)))throw Error('invalid activation version');
      supported(manifest);list.push({manifest,installation:r.installation,desiredEnabled:r.desiredEnabled??false,stateVersion:r.stateVersion??r.installation});
    }
    validateManifestSet(list.map(x=>x.manifest));return list;
  }
  list(){return this.run(async root=>(await this.receipts(root)).map(r=>r.manifest));}
  status(){return this.run(async root=>snapshot(await this.receipts(root)));}
  setEnabled(id:string,enabled:boolean,token:string){
    return this.mutate(async (root,all)=>{
      const records=await this.receipts(root),current=snapshot(records);
      if(token!==current.token)throw Error('stale activation state; refresh plugin list');
      if(typeof enabled!=='boolean')throw Error('invalid activation state');
      const r=records.find(r=>r.manifest.id===id),s=current.statuses.find(s=>s.manifest.id===id);
      if(!r||!s)throw Error('plugin not installed');
      if(enabled)await this.checkBinding(root,r);
      if(enabled&&s.blockedBy.length)throw Error('inactive dependencies: '+s.blockedBy.join(', '));
      const activation=planCatalogActivation(all,{id,enabled,revision:r.installation+':'+r.stateVersion});
      if(!enabled){
        if(r.desiredEnabled)await this.assertReadingLifecycleIdle(root,id);
        const affected=new Set(activation.reconcileOnDisable);
        const managed=all.filter(x=>x.source==='managed'&&affected.has(x.manifest.id));
        if(managed.length){
          // The outer lock excludes cooperating managed runs. Historical orphan
          // receipts must also be clear before committing parent disable.
          if(!this.runtimeRoot)throw Error('runtime receipt root required for mixed parent disable');
          const store=new RunReceipts(this.runtimeRoot);
          await store.locked(async receiptRoot=>{
            const receipts=await store.list(receiptRoot);
            for(const child of managed)assertNoUnresolvedRuns(receipts,child.manifest.id);
          });
        }
      }
      if(r.desiredEnabled===enabled)return current;
      const dir=join(root,'installed',key(id)),target=join(dir,'receipt.json'),temp=join(dir,'receipt-'+randomUUID()+'.tmp');
      const next={...r,desiredEnabled:enabled,stateVersion:randomUUID()};
      try{await writeJson(temp,next);await rename(temp,target);}finally{await rm(temp,{force:true});}
      return snapshot(records.map(x=>x.manifest.id===id?next:x));
    });
  }
  private async page(root:string,manifest:PluginManifest){
      const entry=manifest.entrypoints.ui;
      if(!entry)throw Error('plugin has no static page');
      const parts=safePayloadPath(entry).split('/');
      let dir=join(root,'installed',key(manifest.id),'payload');await directory(dir);
      for(const segment of parts.slice(0,-1)){dir=join(dir,segment);await directory(dir);}
      const path=join(dir,parts.at(-1)!);const st=await lstat(path);
      if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>LIMITS.fileBytes)throw Error('unsafe static entrypoint');
      const bytes=await readFile(path);if(bytes.length>LIMITS.fileBytes)throw Error('static entrypoint too large');
      return {path,bytes,sha256:createHash('sha256').update(bytes).digest('hex')};
  }
  preview(id:string){
    return this.run(async root=>{
      const s=snapshot(await this.receipts(root)).statuses.find(s=>s.manifest.id===id);
      if(!s)throw Error('plugin not installed');
      if(!s.effective)throw Error('plugin inactive');
      const page=await this.page(root,s.manifest);
      return {id,html:page.bytes.toString('utf8')};
    });
  }
  /** Only the single HTML entrypoint of an enabled, stateless native plugin may be refreshed.
   * This is content replacement, not a package upgrade or manifest/resource mutation. */
  staticRefreshPlan(id:string){
    return this.run(async root=>{
      const current=snapshot(await this.receipts(root)),s=current.statuses.find(s=>s.manifest.id===id);
      if(!s)throw Error('plugin not installed');
      if(!s.effective)throw Error('plugin inactive');
      if(s.manifest.kind!=='native'||s.manifest.resources.length||!s.manifest.entrypoints.ui)throw Error('refresh requires a stateless static page');
      const page=await this.page(root,s.manifest);
      return {id,token:current.token,sha256:page.sha256};
    });
  }
  async refreshStaticPage(bytes:Buffer,expected:{token:string;sha256:string}){
    const pkg=decodePackage(bytes),m=pkg.manifest;supported(m);
    if(m.kind!=='native'||m.resources.length||pkg.files.length!==1||pkg.files[0].path!==m.entrypoints.ui)throw Error('refresh requires one stateless static HTML entrypoint');
    return this.mutate(async root=>{
      const current=snapshot(await this.receipts(root));
      if(expected?.token!==current.token)throw Error('stale activation state; refresh plugin list');
      const s=current.statuses.find(s=>s.manifest.id===m.id);
      if(!s||!s.effective)throw Error('plugin inactive or missing');
      if(JSON.stringify(s.manifest)!==JSON.stringify(m))throw Error('refresh manifest mismatch; package upgrade required');
      const page=await this.page(root,s.manifest);
      if(expected.sha256!==page.sha256)throw Error('stale page content; generate a new refresh plan');
      const replacement=pkg.files[0];
      if(replacement.sha256===page.sha256)return {id:m.id,changed:false,sha256:page.sha256};
      const temp=page.path+'.refresh-'+randomUUID()+'.tmp';
      // Same-directory rename atomically replaces the page. Existing receipt and other files are untouched.
      try{
        await writeFile(temp,Buffer.from(replacement.content,'base64'),{flag:'wx',mode:0o600});
        await rename(temp,page.path);
      }finally{await rm(temp,{force:true});}
      return {id:m.id,changed:true,sha256:replacement.sha256};
    });
  }
  /** Narrow metadata-only upgrade of the fixed WebDeck registration. Under
   * both locks, require unchanged payload/contract and no business directory.
   * A single atomic receipt rename preserves installation and enabled state. */
  async upgradeWebdeckRegistration(bytes:Buffer,token:string){
    return this.changeWebdeckRegistration(bytes,token,'upgrade');
  }
  async rollbackWebdeckRegistration(bytes:Buffer,token:string){
    return this.changeWebdeckRegistration(bytes,token,'rollback');
  }
  private async changeWebdeckRegistration(bytes:Buffer,token:string,direction:'upgrade'|'rollback'){
    const [from,to]=direction==='upgrade'?['0.1.0','0.1.1']:['0.1.1','0.1.0'];
    const pkg=decodePackage(bytes),m=pkg.manifest;
    return this.mutate(async(root,all)=>{
      const records=await this.receipts(root),current=snapshot(records);
      if(token!==current.token)throw Error('stale activation state; refresh plugin list');
      const r=records.find(x=>x.manifest.id==='webdeck.bookmarks');
      if(!r)throw Error('plugin not installed');
      const old=r.manifest;
      if(m.id!==old.id||old.version!==from||m.version!==to||m.kind!=='native'||m.parent||m.dependencies.length||m.capabilities.length||m.resources.length||Object.keys(m.entrypoints).length!==1||m.entrypoints.ui!=='dist/index.html'||JSON.stringify({...old,version:m.version})!==JSON.stringify(m)||pkg.files.length!==1||pkg.files[0].path!==m.entrypoints.ui)throw Error('WebDeck upgrade requires compatible registration');
      if(await exists(join(root,'business',key(m.id))))throw Error('WebDeck upgrade requires no supervisor business data');
      if(all.some(x=>x.manifest.parent===m.id||x.manifest.dependencies.some(d=>d.id===m.id)))throw Error('WebDeck upgrade blocked by dependents');
      planCatalogWrite(all,{action:'replace',id:m.id,manifest:m});
      const page=await this.page(root,old);
      if(page.sha256!==pkg.files[0].sha256)throw Error('WebDeck upgrade requires unchanged payload');
      const dir=join(root,'installed',key(m.id)),temp=join(dir,'receipt-'+randomUUID()+'.tmp');
      const next={...r,manifest:m,stateVersion:randomUUID()};
      try{await writeJson(temp,next);await rename(temp,join(dir,'receipt.json'));}finally{await rm(temp,{force:true});}
      return snapshot(records.map(x=>x===r?next:x));
    });
  }
  // Hint only: do not use run()/status() here. They create store directories,
  // acquire locks and recover journals. The explicit POST rechecks everything.
  async canRepairBuiltinUi(id:string,activationRevision:string):Promise<boolean>{
    try{
      if(id!==policy.id)return false;
      const root=await this.uiRepairRoot();
      const busy=async()=>await exists(join(root,'.lock'))||await exists(join(root,CATALOG_WRITE_LOCK_NAME));
      if(await busy())return false;
      await assertNoPendingRemoval(root);
      const {installed,revision}=await this.uiRepairTarget(root,id,activationRevision);
      if(await exists(join(installed,'ui')))return false;
      await verifyLegacyInstallation(installed,revision);
      await assertNoPendingRemoval(root);
      return !await busy()&&!await exists(join(installed,'ui'));
    }catch{return false;}
  }
  private async uiRepairRoot(){
    const stat=await lstat(this.location);
    if(!stat.isDirectory()||stat.isSymbolicLink())throw new BuiltinUiRepairConflict();
    return realpath(this.location);
  }
  private async uiRepairTarget(root:string,id:string,expected:string){
    if(id!==policy.id||typeof expected!=='string'||!/^[0-9a-f]{64}$/.test(expected))throw new BuiltinUiRepairConflict();
    const installed=join(root,'installed',key(id)),transactions=join(root,'transactions');
    for(const path of [transactions,dirname(installed),installed])await directory(path);
    if((await readdir(transactions)).length)throw new BuiltinUiRepairConflict();
    const receipt=await json(join(installed,'receipt.json')) as Receipt;
    if(receipt.manifest.id!==id||!receipt.desiredEnabled||activationKey(receipt)!==expected)
      throw new BuiltinUiRepairConflict('插件状态已变化，请刷新页面后重试。');
    await this.checkBinding(root,receipt);
    return {installed,revision:receipt.installation+':'+receipt.stateVersion};
  }
  async repairBuiltinUi(id:string,activationRevision:string):Promise<{repaired:boolean}>{
    try{
      const root=await this.uiRepairRoot();
      return await withCatalogWriteLock(root,async()=>{
        const lock=join(root,'.lock');
        await acquireStaticStoreLock(lock,this.staticLockWaitMs);
        try{
          const {installed,revision}=await this.uiRepairTarget(root,id,activationRevision);
          const ui=join(installed,'ui');
          if(await exists(ui)){
            await verifyLegacyInstallation(installed,revision);
            await directory(ui);
            if((await readdir(ui)).sort().join('/')!==[policy.style.name,policy.script.name].sort().join('/'))
              throw new BuiltinUiRepairConflict();
            for(const asset of [policy.style,policy.script])await verified(ui,asset,true);
            return {repaired:false};
          }
          // A process interruption leaves only a normal, recoverable stage.
          // No activation, archive, task or worker transition is performed.
          const stage=join(root,'transactions','stage-'+randomUUID());
          await mkdir(stage,{mode:0o700});
          try{
            await stageLegacyUi(installed,revision,stage);
            if(await exists(ui))throw new BuiltinUiRepairConflict();
            await rename(join(stage,'ui'),ui);
            return {repaired:true};
          }finally{await rm(stage,{recursive:true,force:true});}
        }finally{await rmdir(lock);}
      });
    }catch(error){
      if(error instanceof BuiltinUiRepairConflict)throw error;
      throw new BuiltinUiRepairConflict();
    }
  }
  async readingBuiltinDetails(snapshot?:ActivationSnapshot){
    const {sha256}=await readingPackage(),s=snapshot??await this.status();
    return {id:builtinPipe.id,availableVersion:builtinPipe.version,
      installedVersion:s.plugins.find(m=>m.id===builtinPipe.id)?.version??null,token:s.token,sha256};
  }
  async installBuiltinReading(token:string,sha256:string){
    const p=await readingPackage();
    if(typeof token!=='string'||p.sha256!==sha256)throw Error('stale activation state; refresh plugin list');
    return this.#install(p.bytes,token,true);
  }
  async install(bytes:Buffer,expectedToken?:string){
    return this.#install(bytes,expectedToken,false);
  }
  async #install(bytes:Buffer,expectedToken:string|undefined,builtinReading:boolean){
    const pkg=decodePackage(bytes),m=pkg.manifest;supported(m);
    if(m.id.startsWith('managed.'))throw Error('unsupported runtime, capability or resource: managed namespace reserved');
    return this.mutate(async (root,all)=>{
      const records=await this.receipts(root);
      if(expectedToken!==undefined&&snapshot(records).token!==expectedToken)throw Error('stale activation state; refresh plugin list');
      if(records.some(r=>r.manifest.id===m.id))throw Error('plugin already installed');
      validateManifestSet([...records.map(r=>r.manifest),m]);
      planCatalogWrite(all,{action:'install',source:'static',manifest:m});
      const id=key(m.id),data=join(root,'business',id);
      const hasData=await exists(data);
      if(hasData){
        await directory(data);
        await this.assertReadingLifecycleIdle(root,m.id);
        if((await json(join(data,'owner.json')) as {signature?:string}).signature!==signature(m))throw Error('retained data requires compatible manifest/version');
      }
      const createData=!hasData&&business(m).length>0;
      const entries:{area:'installed'|'business';key:string}[]=[
        ...(createData?[{area:'business' as const,key:id}]:[]),{area:'installed',key:id}
      ];
      await transact(root,'install',entries,async stage=>{
        const staged=join(stage,'installed-'+id),stagedData=join(stage,'business-'+id);
        await mkdir(staged,{mode:0o700});
        for(const f of pkg.files){
          const target=join(staged,'payload',...f.path.split('/'));
          await mkdir(dirname(target),{recursive:true,mode:0o700});
          await writeFile(target,Buffer.from(f.content,'base64'),{flag:'wx',mode:0o600});
        }
        for(const r of m.resources.filter(r=>r.retention==='runtime'))await mkdir(join(staged,'runtime',r.kind,r.key),{recursive:true,mode:0o700});
        const installation=randomUUID();
        if(builtinReading){
          const binding=releaseDataBinding(m,installation,signature(m));
          await stageBuiltinReading(stage,staged,installation);
          await writeJson(join(staged,'data-binding.json'),binding);
        }
        await writeJson(join(staged,'receipt.json'),{manifest:m,installation,desiredEnabled:false,stateVersion:randomUUID()});
        if(createData){
          await mkdir(stagedData,{mode:0o700});
          await writeJson(join(stagedData,'owner.json'),{signature:signature(m)});
          for(const r of business(m))await mkdir(join(stagedData,r.key),{mode:0o700});
        }
      });
      return {id:m.id,installed:true,execution:false,restoredData:hasData};
    });
  }
  // An older A installation has no sidecar and retains only its original
  // exact-version claim. Absence never authorizes a cross-version operation.
  private async checkBinding(root:string,r:Receipt){
    if(r.manifest.id!==builtinPipe.id)return;
    const binding=join(root,'installed',key(r.manifest.id),'data-binding.json');
    if(!await exists(binding))return;
    const expected=releaseDataBinding(r.manifest,r.installation,signature(r.manifest));
    if(JSON.stringify(await json(binding))!==JSON.stringify(expected))throw Error('business data binding mismatch');
  }
  /** Physical business ownership check. Retained data is never traversed or
   * deleted by the joint keep-data transaction. Missing declared directories
   * or mismatched ownership require repair before removal. */
  private async checkRetainedBusiness(root:string,r:Receipt){
    await this.checkBinding(root,r);
    const m=r.manifest;
    const p=join(root,'business',key(m.id)),declared=business(m);
    const present=await exists(p);
    if(!present&&declared.length)throw Error('declared business data directory missing: '+m.id);
    if(!present)return;
    await directory(p);
    if((await json(join(p,'owner.json')) as {signature?:string}).signature!==signature(m))throw Error('business data ownership mismatch: '+m.id);
    for(const r of declared)await directory(join(p,r.key));
  }
  async preflightJournalRemoval(scope:RemovalScope,ids:readonly string[]){
    await requireRemovalScope(this.location,scope);
    return this.run(async root=>{
      const records=await this.receipts(root);
      for(const id of ids){
        const r=records.find(x=>x.manifest.id===id);
        if(!r||r.desiredEnabled)throw Error('disabled static target required: '+id);
        await this.checkRetainedBusiness(root,r);
        await this.assertReadingLifecycleIdle(root,id);
      }
    });
  }
  /** Internal one-step adapter, only while the matching journal owns the
   * catalog lock. Reuses the existing static transaction and keep-data rules. */
  async removeJournalStep(scope:RemovalScope,planHash:string,id:string):Promise<{id:string;retained:string[]}>{
    const store=await requireRemovalScope(this.location,scope);
    const peer=this.managedRoot===undefined?[]:await readManagedCatalogPeer(this.managedRoot);
    return this.run(async root=>{
      const records=await this.receipts(root),all=[...this.project(records),...peer];
      assertJournalRemovalStep(await store.current(),planHash,all,id,'static');
      const plan=await this.makePlan(root,id,all);
      if(plan.blockers.length||plan.affected.length!==1||plan.affected[0]!==id)throw Error('journal static step must remove one unblocked leaf');
      const record=records.find(r=>r.manifest.id===id)!;
      await this.checkRetainedBusiness(root,record);
      await this.assertReadingLifecycleIdle(root,id);
      await transact(root,'uninstall',[{area:'installed',key:key(id)}]);
      return {id,retained:plan.businessData};
    });
  }
  private async makePlan(root:string,id:string,all:readonly CatalogWriteRecord[]):Promise<UninstallPlan>{
    const records=await this.receipts(root),ordered=validateManifestSet(records.map(r=>r.manifest));
    if(!ordered.some(m=>m.id===id))throw Error('plugin not installed');
    const targets=new Set([id]);
    // Dependency-first order guarantees parents precede descendants.
    for(const m of ordered)if(m.parent&&targets.has(m.parent))targets.add(m.id);
    const affected=ordered.filter(m=>targets.has(m.id)).reverse().map(m=>m.id);
    const blockers=ordered.filter(m=>!targets.has(m.id)&&m.dependencies.some(d=>targets.has(d.id))).map(m=>m.id);
    // Mixed children are explicit blockers until coordinated removal exists.
    for(const child of all.filter(x=>x.source==='managed'&&x.manifest.parent&&targets.has(x.manifest.parent)))blockers.push(child.manifest.id);
    blockers.sort();
    const businessData:string[]=[];
    for(const target of affected){
      await this.checkBinding(root,records.find(r=>r.manifest.id===target)!);
      const p=join(root,'business',key(target));if(await exists(p)){await directory(p);const m=ordered.find(m=>m.id===target)!;if((await json(join(p,'owner.json')) as {signature?:string}).signature!==signature(m))throw Error('business data ownership mismatch');businessData.push(target);}
    }
    const token=createHash('sha256').update(JSON.stringify({id,affected,blockers,businessData,records})).digest('hex');
    return {id,affected,blockers,businessData,token};
  }
  plan(id:string){return this.mutate((root,all)=>this.makePlan(root,id,all));}
  uninstall(id:string,decision:Decision){
    return this.mutate(async (root,all)=>{
      const plan=await this.makePlan(root,id,all);
      if(decision?.token!==plan.token)throw Error('stale uninstall plan; generate a new plan');
      if(plan.blockers.length)throw Error('dependent plugins block uninstall: '+plan.blockers.join(', '));
      if(!['keep','purge'].includes(decision.data))throw Error('explicit data decision required');
      if(decision.data==='purge'&&decision.confirmPurge!==id)throw Error('second confirmation required: confirm exact plugin ID');
      const graph=planCatalogWrite(all,{action:'uninstall',id});
      if(graph.affected.length!==plan.affected.length||graph.affected.some(x=>!plan.affected.includes(x)))throw Error('cross-registry uninstall requires coordinated transaction');
      for(const target of plan.affected)await this.assertReadingLifecycleIdle(root,target);
      await transact(root,'uninstall',[
        ...plan.affected.map(target=>({area:'installed' as const,key:key(target)})),
        ...(decision.data==='purge'?plan.businessData.map(target=>({area:'business' as const,key:key(target)})):[])
      ]);
      return {removed:plan.affected,retained:decision.data==='keep'?plan.businessData:[],purged:decision.data==='purge'?plan.businessData:[]};
    });
  }
}
