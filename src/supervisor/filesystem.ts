import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { parseManifest, validateManifestSet, type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { decodePackage } from '../../packages/plugin-sdk/src/package.ts';

type Receipt={manifest:PluginManifest; installation:string};
export type UninstallPlan={id:string; affected:string[]; blockers:string[]; businessData:string[]; token:string};
type Decision={token:string; data:'keep'|'purge'; confirmPurge?:string};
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
 * A crash leaves the lock/transaction for operator recovery; do not bypass it.
 * No plugin code is executed or exposed over HTTP in this phase.
 */
export class FilesystemSupervisor{
  private location:string;
  constructor(root:string){this.location=resolve(root);}
  private async run<T>(fn:(root:string)=>Promise<T>):Promise<T>{
    await mkdir(this.location,{recursive:true,mode:0o700});
    if(!(await lstat(this.location)).isDirectory())throw Error('unsafe store root');
    const root=await realpath(this.location);
    const lock=join(root,'.lock');
    try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('store locked; inspect previous operation before recovery');throw e;}
    try{
      for(const name of ['installed','business','transactions']){
        const p=join(root,name);await mkdir(p,{recursive:true,mode:0o700});await directory(p);
      }
      if((await readdir(join(root,'transactions'))).length)throw Error('unfinished transaction; manual recovery required');
      return await fn(root);
    }finally{await rm(lock,{recursive:true,force:true});}
  }
  private async receipts(root:string):Promise<Receipt[]>{
    const list:Receipt[]=[];
    for(const name of (await readdir(join(root,'installed'))).sort()){
      if(!/^[a-f0-9]{64}$/.test(name))throw Error('unexpected installation directory');
      const p=join(root,'installed',name);await directory(p);
      const r=await json(join(p,'receipt.json')) as Receipt;
      const manifest=parseManifest(r.manifest);
      if(key(manifest.id)!==name||typeof r.installation!=='string'||!/^[a-f0-9-]{36}$/.test(r.installation))throw Error('invalid installation receipt');
      supported(manifest);list.push({manifest,installation:r.installation});
    }
    validateManifestSet(list.map(x=>x.manifest));return list;
  }
  list(){return this.run(async root=>(await this.receipts(root)).map(r=>r.manifest));}
  install(bytes:Buffer){
    const pkg=decodePackage(bytes),m=pkg.manifest;supported(m);
    return this.run(async root=>{
      const records=await this.receipts(root);
      if(records.some(r=>r.manifest.id===m.id))throw Error('plugin already installed');
      validateManifestSet([...records.map(r=>r.manifest),m]);
      const id=key(m.id),dest=join(root,'installed',id),data=join(root,'business',id);
      const hasData=await exists(data);
      if(hasData){
        await directory(data);
        if((await json(join(data,'owner.json')) as {signature?:string}).signature!==signature(m))throw Error('retained data requires compatible manifest/version');
      }
      const tx=join(root,'transactions',randomUUID()),staged=join(tx,'program'),stagedData=join(tx,'data');
      await mkdir(tx,{mode:0o700});
      let movedData=false,movedProgram=false,committed=false;
      try{
        await mkdir(staged,{mode:0o700});
        for(const f of pkg.files){
          const target=join(staged,'payload',...f.path.split('/'));
          await mkdir(dirname(target),{recursive:true,mode:0o700});
          await writeFile(target,Buffer.from(f.content,'base64'),{flag:'wx',mode:0o600});
        }
        for(const r of m.resources.filter(r=>r.retention==='runtime'))await mkdir(join(staged,'runtime',r.kind,r.key),{recursive:true,mode:0o700});
        await writeJson(join(staged,'receipt.json'),{manifest:m,installation:randomUUID()});
        if(!hasData&&business(m).length){
          await mkdir(stagedData,{mode:0o700});
          await writeJson(join(stagedData,'owner.json'),{signature:signature(m)});
          for(const r of business(m))await mkdir(join(stagedData,r.key),{mode:0o700});
          await rename(stagedData,data);movedData=true;
        }
        await rename(staged,dest);movedProgram=true;committed=true;
      }catch(e){
        // Undo only newly created resources, never previously retained business data.
        if(movedProgram)await rename(dest,staged);
        if(movedData)await rename(data,stagedData);
        await rm(tx,{recursive:true,force:true});throw e;
      }
      if(committed)await rm(tx,{recursive:true,force:true});
      return {id:m.id,installed:true,execution:false,restoredData:hasData};
    });
  }
  private async makePlan(root:string,id:string):Promise<UninstallPlan>{
    const records=await this.receipts(root),ordered=validateManifestSet(records.map(r=>r.manifest));
    if(!ordered.some(m=>m.id===id))throw Error('plugin not installed');
    const targets=new Set([id]);
    // Dependency-first order guarantees parents precede descendants.
    for(const m of ordered)if(m.parent&&targets.has(m.parent))targets.add(m.id);
    const affected=ordered.filter(m=>targets.has(m.id)).reverse().map(m=>m.id);
    const blockers=ordered.filter(m=>!targets.has(m.id)&&m.dependencies.some(d=>targets.has(d.id))).map(m=>m.id);
    const businessData:string[]=[];
    for(const target of affected){
      const p=join(root,'business',key(target));if(await exists(p)){await directory(p);const m=ordered.find(m=>m.id===target)!;if((await json(join(p,'owner.json')) as {signature?:string}).signature!==signature(m))throw Error('business data ownership mismatch');businessData.push(target);}
    }
    const token=createHash('sha256').update(JSON.stringify({id,affected,blockers,businessData,records})).digest('hex');
    return {id,affected,blockers,businessData,token};
  }
  plan(id:string){return this.run(root=>this.makePlan(root,id));}
  uninstall(id:string,decision:Decision){
    return this.run(async root=>{
      const plan=await this.makePlan(root,id);
      if(decision?.token!==plan.token)throw Error('stale uninstall plan; generate a new plan');
      if(plan.blockers.length)throw Error('dependent plugins block uninstall: '+plan.blockers.join(', '));
      if(!['keep','purge'].includes(decision.data))throw Error('explicit data decision required');
      if(decision.data==='purge'&&decision.confirmPurge!==id)throw Error('second confirmation required: confirm exact plugin ID');
      const tx=join(root,'transactions',randomUUID());await mkdir(tx,{mode:0o700});
      const moved:{from:string;to:string}[]=[];
      async function move(from:string,to:string){await rename(from,to);moved.push({from,to});}
      try{
        for(const target of plan.affected)await move(join(root,'installed',key(target)),join(tx,'program-'+key(target)));
        if(decision.data==='purge')for(const target of plan.businessData)await move(join(root,'business',key(target)),join(tx,'data-'+key(target)));
      }catch(e){
        for(const entry of moved.reverse())await rename(entry.to,entry.from);
        await rm(tx,{recursive:true,force:true});throw e;
      }
      // Cleanup failure leaves a transaction and blocks new operations; never report success.
      await rm(tx,{recursive:true,force:true});
      return {removed:plan.affected,retained:decision.data==='keep'?plan.businessData:[],purged:decision.data==='purge'?plan.businessData:[]};
    });
  }
}
