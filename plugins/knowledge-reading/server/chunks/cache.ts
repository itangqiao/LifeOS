import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {open,lstat,realpath,link,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {checkPlan,chunkKey,SAMPLE_RATE,type ChunkPlan} from './plan.ts';
import {validateTranscriptSegments} from '../../subtitle-import.ts';
import type {TranscriptSegment} from '../../subtitles.ts';

const LIMIT=8*1024*1024;
type Verified=Readonly<{schema:1;key:string;index:number;segments:TranscriptSegment[];sha256:string}>;
const digest=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
const missing=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
// The caller owns an already-created, private, per-task directory and the
// Supervisor reservation. No automatic directory creation, path selection,
// eviction, or cross-task sharing. Same-user hostile writers are out of scope.
async function privateRoot(dir:string){
 const path=resolve(dir),s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o077)!==0||
   (process.getuid!==undefined&&s.uid!==process.getuid()))throw Error('unsafe chunk cache directory');
 return realpath(path);
}
async function read(root:string,leaf:string):Promise<Buffer|null>{
 let fd;
 try{fd=await open(join(root,leaf),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}
 catch(e){if(missing(e))return null;throw e;}
 try{
  const s=await fd.stat();
  if(!s.isFile()||s.nlink!==1||(s.mode&0o077)!==0||
     (process.getuid!==undefined&&s.uid!==process.getuid())||s.size>LIMIT||s.size<1)throw Error('unsafe chunk cache file');
  const bytes=Buffer.alloc(s.size);
  let offset=0;
  while(offset<bytes.length){
   const r=await fd.read(bytes,offset,bytes.length-offset,offset);
   if(!r.bytesRead)throw Error('truncated chunk cache file');offset+=r.bytesRead;
  }
  const after=await fd.stat();
  if(after.size!==s.size||after.mtimeMs!==s.mtimeMs||after.ctimeMs!==s.ctimeMs)throw Error('chunk cache changed');
  return bytes;
 }finally{await fd.close();}
}
// Immutable publication: fsync data, atomically link into the final name,
// unlink staging, then fsync the containing directory. Existing bytes are
// accepted only if identical; conflicts never overwrite verified data.
// A crash between link and unlink may leave a two-link record; fail closed.
async function publish(root:string,leaf:string,bytes:Buffer){
 if(bytes.length>LIMIT||!bytes.length)throw Error('chunk cache capacity');
 const target=join(root,leaf),temp=join(root,'.'+randomUUID()+'.tmp');
 const fd=await open(temp,'wx',0o600);
 try{
  try{await fd.writeFile(bytes);await fd.sync();}finally{await fd.close();}
  try{await link(temp,target);}catch(e){
   if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
   const old=await read(root,leaf);
   if(!old?.equals(bytes))throw Error('chunk cache conflict');
  }
 }finally{await unlink(temp);}
 const dir=await open(root,constants.O_RDONLY|constants.O_DIRECTORY);
 try{await dir.sync();}finally{await dir.close();}
}
function planBytes(plan:ChunkPlan){return Buffer.from(JSON.stringify(checkPlan(plan)));}
async function requirePlan(root:string,plan:ChunkPlan){
 const bytes=await read(root,'plan.json');
 if(!bytes?.equals(planBytes(plan)))throw Error('chunk ledger identity mismatch');
}
export async function initializeChunkLedger(dir:string,plan:ChunkPlan){
 const root=await privateRoot(dir);
 await publish(root,'plan.json',planBytes(plan));
}
function verified(plan:ChunkPlan,index:number,segments:unknown):Verified{
 const key=chunkKey(plan,index),range=plan.chunks[index];
 // Explicit empty results can represent a successfully processed silent chunk.
 // P0b.4 must establish engine success and verify speech coverage before final save.
 const rows=Array.isArray(segments)&&segments.length===0?[]:validateTranscriptSegments(segments);
 const end=Math.floor((range.end-range.start)*1000/SAMPLE_RATE);
 if(rows.some(r=>r.endMs>end))throw Error('chunk timestamp outside PCM');
 const body={schema:1 as const,key,index,segments:rows};
 return {...body,sha256:digest(JSON.stringify(body))};
}
const leaf=(plan:ChunkPlan,index:number)=>chunkKey(plan,index)+'.json';
export async function storeVerifiedChunk(dir:string,plan:ChunkPlan,index:number,segments:unknown){
 const p=checkPlan(plan),root=await privateRoot(dir);
 await requirePlan(root,p);
 const result=verified(p,index,segments);
 await publish(root,leaf(p,index),Buffer.from(JSON.stringify(result)));
 return result;
}
async function load(root:string,plan:ChunkPlan,index:number):Promise<Verified|null>{
 const bytes=await read(root,leaf(plan,index));
 if(!bytes)return null;
 const value=JSON.parse(bytes.toString('utf8')) as Verified;
 const canonical=verified(plan,index,value.segments);
 if(!bytes.equals(Buffer.from(JSON.stringify(canonical))))throw Error('chunk result integrity mismatch');
 return canonical;
}
export async function loadVerifiedChunk(dir:string,plan:ChunkPlan,index:number){
 const p=checkPlan(plan),root=await privateRoot(dir);
 await requirePlan(root,p);
 return load(root,p,index);
}
// The durable ledger is the immutable plan plus each immutable verified
// record. No separate mutable index can claim success ahead of publication.
// Submitted/committed, runtime ownership and restart reconciliation are P0b.4.
export async function inspectChunkLedger(dir:string,plan:ChunkPlan){
 const p=checkPlan(plan),root=await privateRoot(dir);
 await requirePlan(root,p);
 const rows=[];
 let verifiedSamples=0;
 for(const range of p.chunks){
  const result=await load(root,p,range.index);
  if(result)verifiedSamples+=range.coreEnd-range.coreStart;
  rows.push({index:range.index,state:result?'verified' as const:'planned' as const});
 }
 return {rows,verifiedSamples,totalSamples:p.identity.samples};
}
