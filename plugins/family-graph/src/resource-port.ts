import {decodeFamily,encodeFamily} from './archive.ts';
import {archiveRevision,previewEdits,type EditPreview} from './edit-preview.ts';
import {inspectQuality} from './quality.ts';

/** Proposed module-local port, not a Kernel SDK or authorization mechanism.
 * A trusted host binds the port to ONE authorized family archive. Versions
 * must be opaque, non-reusable, and scoped to that resource incarnation. */
export type FamilyResourceSnapshot={version:string;archive:Buffer};
export interface FamilyResourcePort {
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
 readonly code:'conflict'|'unavailable'|'preview-mismatch';
 constructor(code:FamilyResourceError['code']){super(code);this.code=code;}
}
export function createFamilyResourceService(port:FamilyResourcePort){
 async function plan(expectedVersion:string,patch:unknown){
  validateVersion(expectedVersion);
  const snapshot=await port.read();validateVersion(snapshot.version);
  if(snapshot.version!==expectedVersion)throw new FamilyResourceError('conflict');
  if(!Buffer.isBuffer(snapshot.archive))throw Error('invalid archive snapshot');
  const family=decodeFamily(snapshot.archive);
  const edit=previewEdits(family,archiveRevision(family),patch);
  const receipt:FamilyResourcePreview={expectedVersion,candidateDigest:edit.afterRevision,changed:edit.changed,counts:edit.counts,quality:inspectQuality(edit.next).counts};
  return {receipt,next:encodeFamily(edit.next)};
 }
 return {
  async read(){const snapshot=await port.read();validateVersion(snapshot.version);if(!Buffer.isBuffer(snapshot.archive))throw Error('invalid archive snapshot');return {version:snapshot.version,family:decodeFamily(snapshot.archive)};},
  async preview(expectedVersion:string,patch:unknown):Promise<FamilyResourcePreview>{return (await plan(expectedVersion,patch)).receipt;},
  async commit(expectedVersion:string,patch:unknown,candidateDigest:string){
   if(typeof candidateDigest!=='string'||!/^[a-f0-9]{64}$/.test(candidateDigest))throw new FamilyResourceError('preview-mismatch');
   const {receipt,next}=await plan(expectedVersion,patch);
   if(receipt.candidateDigest!==candidateDigest)throw new FamilyResourceError('preview-mismatch');
   if(!receipt.changed)return {status:'unchanged' as const,version:expectedVersion};
   const result=await port.compareAndSwap(expectedVersion,next);
   if(result.status==='conflict'||result.status==='unavailable')throw new FamilyResourceError(result.status);
   if(result.status!=='written')throw Error('invalid resource response');
   validateVersion(result.version);
   if(result.version===expectedVersion)throw Error('host violated resource version contract');
   return {status:'written' as const,version:result.version};
  }
 };
}
