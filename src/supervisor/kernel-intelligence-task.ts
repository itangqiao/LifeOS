import {randomUUID} from 'node:crypto';
import {mkdir,lstat,realpath,readdir,readFile,writeFile,rename,rmdir,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {refreshIntelligenceResilient} from '../../plugins/ai-intelligence/src/refresh.ts';
import {collectFullIntelligence} from '../../plugins/ai-intelligence/src/full-collection.ts';
import {loadMembershipView} from '../../plugins/ai-intelligence/src/membership-integration.ts';
import {loadHistoryDashboard} from '../../plugins/ai-intelligence/src/history-dashboard.ts';
import type {ReleaseReport} from '../../plugins/ai-intelligence/src/releases.ts';

const task='ai.intelligence.refresh' as const,plugin='ai.intelligence';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
type Plan={id:string;token:string;sha256:string};
type TaskBase={schema:1;id:string;task:typeof task;pluginId:typeof plugin;startedAt:string;expectedSha256:string};
export type TaskReceipt=TaskBase&({state:'running'}|{state:'unconfirmed';finishedAt:string}|{state:'succeeded';finishedAt:string;changed:boolean;sha256:string;checkedAt:string;changeCount:number;historicalSources:number});
const date=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function parseReceipt(v:unknown):TaskReceipt{
 const x=v as TaskReceipt;
 if(!x||typeof x!=='object'||x.schema!==1||typeof x.id!=='string'||!uuid.test(x.id)||x.task!==task||x.pluginId!==plugin||!date(x.startedAt)||!hex.test(x.expectedSha256))throw Error('invalid kernel task receipt');
 const keys=['schema','id','task','pluginId','startedAt','expectedSha256','state'];
 if(x.state==='succeeded'){
  keys.push('finishedAt','changed','sha256','checkedAt','changeCount','historicalSources');
  if(!date(x.finishedAt)||!date(x.checkedAt)||typeof x.changed!=='boolean'||!hex.test(x.sha256)||!Number.isSafeInteger(x.changeCount)||x.changeCount<0||!Number.isSafeInteger(x.historicalSources)||x.historicalSources<0||x.historicalSources>6)throw Error('invalid kernel task result');
 }else if(x.state==='unconfirmed'){
  keys.push('finishedAt');if(!date(x.finishedAt))throw Error('invalid kernel task completion');
 }else if(x.state!=='running')throw Error('invalid kernel task state');
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error('unexpected kernel task receipt field');
 return x;
}
async function privateDirectory(path:string){
 const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe kernel task directory');
}
async function directory(staticRoot:string,create:boolean){
 const requested=resolve(staticRoot);let st;
 try{st=await lstat(requested);}catch(e){if(missing(e)&&!create)return null;throw e;}
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe kernel task root');
 const root=await realpath(requested),dir=join(root,'.kernel-tasks');
 if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;});
 try{await privateDirectory(dir);}catch(e){if(missing(e)&&!create)return null;throw e;}
 return dir;
}
async function records(dir:string){
 const names=await readdir(dir);if(names.length>501)throw Error('kernel task history capacity exceeded');
 const result:TaskReceipt[]=[];
 for(const name of names.sort()){
  if(name==='.lock'){await privateDirectory(join(dir,name));continue;}
  if(!name.endsWith('.json')||!uuid.test(name.slice(0,-5)))throw Error('unexpected kernel task artifact; inspect before recovery');
  const p=join(dir,name),s=await lstat(p);
  if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>4096||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe kernel task receipt');
  const row=parseReceipt(JSON.parse(await readFile(p,'utf8')));
  if(name!==row.id+'.json')throw Error('kernel task receipt identity mismatch');
  result.push(row);
 }
 return result.sort((a,b)=>b.startedAt.localeCompare(a.startedAt)||a.id.localeCompare(b.id));
}
async function save(dir:string,row:TaskReceipt){
 const temp=join(dir,'.tmp-'+randomUUID());
 try{await writeFile(temp,JSON.stringify(parseReceipt(row)),{flag:'wx',mode:0o600});await rename(temp,join(dir,row.id+'.json'));}
 finally{await rm(temp,{force:true});}
}
export async function listKernelTasks(staticRoot:string){
 const dir=await directory(staticRoot,false);
 return dir?records(dir):[];
}
async function observeLock(dir:string){
 try{await privateDirectory(join(dir,'.lock'));return true;}
 catch(e){if(missing(e))return false;throw e;}
}
export async function observeKernelTasks(staticRoot:string){
 const dir=await directory(staticRoot,false);
 const before=dir?await observeLock(dir):false,rows=dir?await records(dir):[],after=dir?await observeLock(dir):false;
 return {checkedAt:new Date().toISOString(),advisory:true as const,locked:before||after,total:rows.length,
  running:rows.filter(r=>r.state==='running').length,unconfirmed:rows.filter(r=>r.state==='unconfirmed').length,
  records:rows.slice(0,100).map(r=>({id:r.id,task:r.task,pluginId:r.pluginId,state:r.state,startedAt:r.startedAt,
   ...(r.state==='running'?{}:{finishedAt:r.finishedAt}),
   ...(r.state==='succeeded'?{checkedAt:r.checkedAt,changed:r.changed,changeCount:r.changeCount,historicalSources:r.historicalSources}:{})}))};
}
export type KernelTaskSnapshot=Awaited<ReturnType<typeof observeKernelTasks>>;
/** An operator verifies that the old writer is gone and explicitly removes
 * its stale lock before using this entry. Never steal a lock, mark success
 * from a page hash, retry network collection or mutate the business page.
 * All receipt changes require the same task lock as runIntelligenceTask. */
export async function recoverIntelligenceTask(staticRoot:string,id:string){
 if(typeof id!=='string'||!uuid.test(id))throw Error('exact task ID required');
 const dir=await directory(staticRoot,false);
 if(!dir)throw Error('task history not found');
 const lock=join(dir,'.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('kernel task busy or stale lock; inspect before recovery');throw e;}
 try{
  const all=await records(dir),row=all.find(r=>r.id===id);
  if(!row)throw Error('task receipt not found');
  if(row.state!=='running')throw Error('only an interrupted running receipt can be recovered');
  if(all.filter(r=>r.state==='running').length!==1)throw Error('ambiguous running task receipts; inspect manually');
  const next:TaskReceipt={...row,state:'unconfirmed',finishedAt:new Date().toISOString()};
  await save(dir,next);
  return next;
 }finally{
  try{await rmdir(lock);}catch{try{console.warn('kernel task lock cleanup failed; inspect before recovery');}catch{/* diagnostic only */}}
 }
}
/** Bind the existing refresher's own plan to the caller's explicit preview.
 * Its original page CAS protects against disable, reinstall and concurrent
 * content changes. Never hold the global catalog lock across network I/O. */
class BoundRefreshSupervisor extends FilesystemSupervisor{
 private expected:Plan;
 constructor(root:string,expected:Plan){super(root);this.expected=expected;}
 override async staticRefreshPlan(id:string){
  const current=await super.staticRefreshPlan(id);
  if(id!==plugin||current.token!==this.expected.token||current.sha256!==this.expected.sha256)throw Error('stale kernel task plan; refresh preview');
  return current;
 }
}
export async function planIntelligenceTask(staticRoot:string){
 const plan=await new FilesystemSupervisor(staticRoot).staticRefreshPlan(plugin);
 return {task,...plan};
}
/** Trusted local operator entry, one fixed in-repo handler. No caller-supplied
 * command, URL, file path, manifest or task code. The optional collector is
 * a host-only deterministic test seam, never exposed through CLI or HTTP. */
export async function runIntelligenceTask(staticRoot:string,expected:Plan,collect?:()=>Promise<ReleaseReport>){
 if(expected.id!==plugin||!hex.test(expected.token)||!hex.test(expected.sha256))throw Error('exact intelligence refresh plan required');
 const bound={...expected};
 const manager=new BoundRefreshSupervisor(staticRoot,bound);
 await manager.staticRefreshPlan(plugin);
 const dir=(await directory(staticRoot,true))!,lock=join(dir,'.lock');
 try{await mkdir(lock,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('kernel task busy or stale lock; inspect before recovery');throw e;}
 try{
  const previous=await records(dir);
  if(previous.length>=500)throw Error('kernel task history capacity exceeded');
  if(previous.some(x=>x.state==='running'))throw Error('unresolved kernel task; inspect before recovery');
  await manager.staticRefreshPlan(plugin);
  const manifest=JSON.parse(await readFile(new URL('../../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
  const row:TaskBase={schema:1,id:randomUUID(),task,pluginId:plugin,startedAt:new Date().toISOString(),expectedSha256:bound.sha256};
  await save(dir,{...row,state:'running'});
  try{
   const membership=collect?undefined:await loadMembershipView(),history=collect?undefined:await loadHistoryDashboard();
   const result=await refreshIntelligenceResilient(manager,manifest,collect??collectFullIntelligence,membership,history);
   const historicalSources=result.sources.reduce((n,s)=>n+Number(s.latest.status==='historical')+Number(s.recent.status==='historical'),0)+Number(result.chatgpt?.status==='historical')+Number(result.models?.status==='historical');
   const done:TaskReceipt={...row,state:'succeeded',finishedAt:new Date().toISOString(),changed:result.changed,sha256:result.sha256,checkedAt:result.checkedAt,changeCount:result.changeCount,historicalSources};
   await save(dir,done);return done;
  }catch{
   // A failure can happen after the refresh CAS committed. Do not label it
   // a definite rollback, save raw source errors or blindly retry.
   const uncertain:TaskReceipt={...row,state:'unconfirmed',finishedAt:new Date().toISOString()};
   await save(dir,uncertain);return uncertain;
  }
 }finally{
  try{await rmdir(lock);}catch{try{console.warn('kernel task lock cleanup failed; inspect before recovery');}catch{/* diagnostic only */}}
 }
}
