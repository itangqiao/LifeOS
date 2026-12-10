import {createHash} from 'node:crypto';
import {decodeFamily,encodeFamily} from './archive.ts';
import {archiveRevision,previewEdits,type EditPreview} from './edit-preview.ts';
import {inspectQuality} from './quality.ts';

/** Proposed module-local port, not a Kernel SDK or authorization mechanism.
 * A trusted host binds the port to ONE authorized family archive. Versions
 * must be opaque, non-reusable, and scoped to that resource incarnation. */
export type FamilyResourceSnapshot={version:string;archive:Buffer};
export type FamilyResourceBinding={resourceId:string;incarnation:string};
export interface FamilyResourcePort {
 /** Trusted host-provided binding, never derived from a browser request. */
 readonly binding:FamilyResourceBinding;
 read():Promise<FamilyResourceSnapshot>;
 /** Host must check authorization, lifecycle and expectedVersion atomically
  * with the write. A refusal must leave the archive unchanged. */
 compareAndSwap(expectedVersion:string,archive:Buffer):Promise<
  {status:'written';version:string}|{status:'conflict'|'unavailable'}
 >;
}
export type FamilyResourcePreview={expectedVersion:string;candidateDigest:string;changed:boolean;counts:EditPreview['counts'];quality:ReturnType<typeof inspectQuality>['counts']};
function validateVersion(v:unknown):asserts v is string{
 if(typeof v!=='string'||v.length<1||v.length>256||/[\u0000-\u001f\u007f]/u.test(v))throw Error('invalid resource version');
}
export class FamilyResourceError extends Error{
 readonly code:'conflict'|'unavailable'|'preview-mismatch'|'invalid-host-response'|'outcome-unknown';
 constructor(code:FamilyResourceError['code']){super(code);this.code=code;}
}
/** Strict UTF-8 and canonical versioned bytes for this proposed host port.
 * Import/migration of legacy archives remains an explicit CLI operation. */
function decodeSnapshot(snapshot:FamilyResourceSnapshot){
 validateVersion(snapshot.version);
 if(!Buffer.isBuffer(snapshot.archive))throw new FamilyResourceError('invalid-host-response');
 const bytes=Buffer.from(snapshot.archive);
 let family;
 try{
  new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  family=decodeFamily(bytes);
  if(!encodeFamily(family).equals(bytes))throw Error('noncanonical archive');
 }catch{throw new FamilyResourceError('invalid-host-response');}
 return family;
}
export function createFamilyResourceService(port:FamilyResourcePort){
 const binding={...port.binding};
 validateVersion(binding.resourceId);validateVersion(binding.incarnation);
 const checkBinding=()=>{
  if(port.binding.resourceId!==binding.resourceId||port.binding.incarnation!==binding.incarnation)throw new FamilyResourceError('unavailable');
 };
 const digest=(version:string,archiveDigest:string)=>createHash('sha256').update(JSON.stringify(['lifeos.family.preview.v2',binding.resourceId,binding.incarnation,version,archiveDigest])).digest('hex');
 async function snapshot(){
  checkBinding();const s=await port.read();checkBinding();
  return {version:s.version,family:decodeSnapshot(s)};
 }
 async function plan(expectedVersion:string,patch:unknown){
  validateVersion(expectedVersion);
  const current=await snapshot();
  if(current.version!==expectedVersion)throw new FamilyResourceError('conflict');
  const family=current.family;
  const edit=previewEdits(family,archiveRevision(family),patch);
  const receipt:FamilyResourcePreview={expectedVersion,candidateDigest:digest(expectedVersion,edit.afterRevision),changed:edit.changed,counts:edit.counts,quality:inspectQuality(edit.next).counts};
  return {receipt,next:encodeFamily(edit.next)};
 }
 return {
  async read(){return snapshot();},
  async preview(expectedVersion:string,patch:unknown):Promise<FamilyResourcePreview>{return (await plan(expectedVersion,patch)).receipt;},
  async commit(expectedVersion:string,patch:unknown,candidateDigest:string){
   if(typeof candidateDigest!=='string'||!/^[a-f0-9]{64}$/.test(candidateDigest))throw new FamilyResourceError('preview-mismatch');
   const {receipt,next}=await plan(expectedVersion,patch);
   if(receipt.candidateDigest!==candidateDigest)throw new FamilyResourceError('preview-mismatch');
   if(!receipt.changed)return {status:'unchanged' as const,version:expectedVersion};
   checkBinding();
   let result;
   try{result=await port.compareAndSwap(expectedVersion,next);}catch{throw new FamilyResourceError('outcome-unknown');}
   if(result?.status==='conflict'||result?.status==='unavailable')throw new FamilyResourceError(result.status);
   if(result?.status!=='written')throw new FamilyResourceError('outcome-unknown');
   try{validateVersion(result.version);checkBinding();}catch{throw new FamilyResourceError('outcome-unknown');}
   if(result.version===expectedVersion)throw new FamilyResourceError('outcome-unknown');
   return {status:'written' as const,version:result.version};
  }
 };
}
