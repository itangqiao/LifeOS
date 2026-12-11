import {randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,realpath,mkdir,open,writeFile,rename,rm,rmdir,readdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {withCatalogWriteLock} from './catalog-write-lock.ts';
import {catalogEligibility} from './catalog-activation.ts';
import {parseProductRequest,collectProductNetwork,type ProductRequest,type ProductResult,type StageEvent,type ProductCollectors} from '../../plugins/network-diagnostics/src/product-probe.ts';
import {collectNetwork} from '../../plugins/network-diagnostics/src/diagnostics.ts';
import {collectQuality} from '../../plugins/network-diagnostics/src/curl-evidence.ts';
import {collectSeries} from '../../plugins/network-diagnostics/src/quality-series.ts';
import {collectTraces} from '../../plugins/network-diagnostics/src/route-trace.ts';
import {collectGlobalping} from '../../plugins/network-diagnostics/src/globalping.ts';
import {collectAsnEvidence} from '../../plugins/network-diagnostics/src/asn-evidence.ts';

const plugin='network.diagnostics';
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const revisionPattern=/^[a-f0-9-]{36}:[a-f0-9-]{36}$/;
const MAX_BYTES=1024*1024,MAX_RECEIPTS=100,PREVIEW_MS=5*60*1000;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
const owned=(s:{uid:number;mode:number})=>(s.mode&0o077)===0&&(typeof process.getuid!=='function'||s.uid===process.getuid());
const production:ProductCollectors={local:collectNetwork,egress:collectQuality,samples:collectSeries,trace:collectTraces,remote:collectGlobalping,asn:collectAsnEvidence};
type State='preview'|'running'|'cancel-requested'|'cancelled'|'unconfirmed'|'completed'|'partial'|'failed';
export type NetworkReceipt={schema:1;id:string;revision:string;request:ProductRequest;createdAt:string;state:State;events:StageEvent[];finishedAt?:string;result?:ProductResult};
const states:State[]=['preview','running','cancel-requested','cancelled','unconfirmed','completed','partial','failed'];
const requireId=(id:unknown):string=>{if(typeof id!=='string'||!idPattern.test(id))throw Error('exact network receipt ID required');return id;};
const validDate=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function parseReceipt(v:unknown,id:string):NetworkReceipt{
 const x=v as NetworkReceipt;
 if(!x||typeof x!=='object'||x.schema!==1||x.id!==id||!revisionPattern.test(x.revision)||!validDate(x.createdAt)||!states.includes(x.state)||!Array.isArray(x.events)||x.events.length>12)throw Error('invalid network receipt');
 if(Object.keys(x).some(k=>!['schema','id','revision','request','createdAt','state','events','finishedAt','result'].includes(k)))throw Error('unexpected network receipt field');
 parseProductRequest(x.request);
 if(x.events.some(e=>!e||!['local','egress','samples','trace','remote','asn'].includes(e.stage)||!['running','completed','failed'].includes(e.state)||!validDate(e.at)))throw Error('invalid network stage');
 const terminal=['cancelled','unconfirmed','completed','partial','failed'].includes(x.state);
 if(terminal!==validDate(x.finishedAt)||(!terminal&&x.finishedAt!==undefined))throw Error('invalid network receipt finish');
 const hasResult=['completed','partial','failed'].includes(x.state);
 if(hasResult!==!!x.result||(!hasResult&&x.result!==undefined))throw Error('invalid network result');
 if(x.result&&(x.result.state!==x.state||JSON.stringify(parseProductRequest(x.result.request))!==JSON.stringify(parseProductRequest(x.request))||JSON.stringify(x.result.events)!==JSON.stringify(x.events)))throw Error('network result mismatch');
 return x;
}
async function directory(root:string,create:boolean){
 const requested=resolve(root),s=await lstat(requested);
 if(!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o022)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe network store root');
 const dir=join(await realpath(requested),'.kernel-network');
 if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;});
 const d=await lstat(dir);
 if(!d.isDirectory()||d.isSymbolicLink()||!owned(d)||await realpath(dir)!==dir)throw Error('unsafe network receipt directory');
 return dir;
}
async function read(dir:string,id:string):Promise<NetworkReceipt>{
 requireId(id);
 const fd=await open(join(dir,id+'.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{const s=await fd.stat();if(!s.isFile()||s.nlink!==1||!owned(s)||s.size>MAX_BYTES)throw Error('unsafe network receipt');return parseReceipt(JSON.parse(await fd.readFile('utf8')),id);}
 finally{await fd.close();}
}
async function save(dir:string,row:NetworkReceipt){
 const bytes=Buffer.from(JSON.stringify(parseReceipt(row,row.id)));
 if(bytes.length>MAX_BYTES)throw Error('network receipt exceeds size limit');
 const tmp=join(dir,'.tmp-'+randomUUID());
 try{await writeFile(tmp,bytes,{mode:0o600,flag:'wx'});await rename(tmp,join(dir,row.id+'.json'));}
 finally{await rm(tmp,{force:true});}
}
async function revision(root:string){
 const records=await new FilesystemSupervisor(root,undefined,undefined,500).catalogWriteRecords();
 const row=records.find(r=>r.source==='static'&&r.manifest.id===plugin);
 if(!row||!revisionPattern.test(row.revision)||!catalogEligibility(records).find(s=>s.id===plugin)?.eligible)throw Error('enabled network installation required');
 return row.revision;
}
async function current(root:string,row:NetworkReceipt){if(await revision(root)!==row.revision)throw Error('stale network installation');}
async function activeLock(dir:string){
 const lock=join(dir,'.run-lock');
 const s=await lstat(lock);if(!s.isDirectory()||s.isSymbolicLink()||!owned(s)||await realpath(lock)!==lock)throw Error('unsafe network run lock');return lock;
}
/** Host-only, fixed local manual capability. All lifecycle/receipt operations
 * share the existing catalog coordinator. No caller paths or credentials. */
export async function previewNetworkTask(root:string,raw:unknown){
 const request=parseProductRequest(raw);
 return withCatalogWriteLock(root,async()=>{
  const rev=await revision(root),dir=await directory(root,true),names=await readdir(dir);
  if(names.some(n=>n!=='.run-lock'&&!(n.endsWith('.json')&&idPattern.test(n.slice(0,-5)))))throw Error('unexpected network artifact; inspect before recovery');
  if(names.filter(n=>n!=='.run-lock').length>=MAX_RECEIPTS)throw Error('network receipt capacity reached');
  const row:NetworkReceipt={schema:1,id:randomUUID(),revision:rev,request,createdAt:new Date().toISOString(),state:'preview',events:[]};
  await save(dir,row);return row;
 });
}
export async function observeNetworkTask(root:string,id:string){
 requireId(id);
 return withCatalogWriteLock(root,async()=>{const dir=await directory(root,false),row=await read(dir,id);await current(root,row);return row;});
}
export async function cancelNetworkTask(root:string,id:string){
 requireId(id);
 return withCatalogWriteLock(root,async()=>{
  const dir=await directory(root,false),row=await read(dir,id);await current(root,row);
  if(row.state!=='running'&&row.state!=='cancel-requested')throw Error('network task not running');
  await activeLock(dir);
  const next:NetworkReceipt={...row,state:'cancel-requested'};await save(dir,next);return {id,state:next.state};
 });
}
export async function runNetworkTask(root:string,id:string,deps:ProductCollectors=production){
 requireId(id);
 const begun=await withCatalogWriteLock(root,async()=>{
  const dir=await directory(root,false),row=await read(dir,id);await current(root,row);
  if(row.state!=='preview'||Date.now()-Date.parse(row.createdAt)>PREVIEW_MS||Date.parse(row.createdAt)>Date.now())throw Error('network preview consumed or expired');
  const lock=join(dir,'.run-lock');
  // Never steal an existing or ambiguous lock. If the following receipt
  // write fails, preserve the lock for explicit operator recovery.
  await mkdir(lock,{mode:0o700});
  const next:NetworkReceipt={...row,state:'running'};await save(dir,next);
  return {dir,row:next};
 });
 const events:StageEvent[]=[];let blocked=false;
 async function guard(){
  if(blocked)throw Error('network task blocked');
  try{
   await withCatalogWriteLock(root,async()=>{
    const dir=await directory(root,false);if(dir!==begun.dir)throw Error('network store changed');
    await activeLock(dir);
    const row=await read(dir,id);await current(root,row);
    if(row.state!=='running')throw Error('network task no longer admitted');
    await save(dir,{...row,events:[...events]});
   });
  }catch(e){blocked=true;throw e;}
 }
 function wrap<A extends unknown[],R>(fn:(...args:A)=>Promise<R>){return async(...args:A):Promise<R>=>{await guard();return fn(...args);};}
 const guarded:ProductCollectors={local:wrap(deps.local),egress:wrap(deps.egress),samples:wrap(deps.samples),trace:wrap(deps.trace),remote:wrap(deps.remote),asn:wrap(deps.asn)};
 let result:ProductResult|undefined;
 try{result=await collectProductNetwork(begun.row.request,event=>events.push(event),guarded);}catch{blocked=true;}
 return withCatalogWriteLock(root,async()=>{
  const dir=await directory(root,false);if(dir!==begun.dir)throw Error('network store changed');
  const lock=await activeLock(dir),row=await read(dir,id);
  if(row.state!=='running'&&row.state!=='cancel-requested')throw Error('network receipt changed');
  let eligible=true;try{await current(root,row);}catch{eligible=false;}
  // A cancelled/invalidated task never publishes raw results. In-flight
  // probes may finish, but no later stage is admitted after a failed guard.
  let next:NetworkReceipt={...row,state:row.state==='cancel-requested'?'cancelled':'unconfirmed',finishedAt:new Date().toISOString()};
  if(row.state==='running'&&eligible&&!blocked&&result){
   const candidate:NetworkReceipt={...next,state:result.state,events:result.events,result};
   if(Buffer.byteLength(JSON.stringify(candidate))<=MAX_BYTES)next=candidate;
  }
  await save(dir,next);
  try{await rmdir(lock);}catch{/* fail closed on remaining lock; never steal it */}
  // Return no report if this installation was disabled/replaced.
  return {id,state:next.state};
 });
}
