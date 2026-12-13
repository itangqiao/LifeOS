import {createHash} from 'node:crypto';

export const SAMPLE_RATE=16000;
export const CORE_SAMPLES=600*SAMPLE_RATE;
export const PAD_SAMPLES=SAMPLE_RATE;
export const MAX_SAMPLES=10800*SAMPLE_RATE;
const SHA=/^[a-f0-9]{64}$/;
export type ChunkRange=Readonly<{index:number;coreStart:number;coreEnd:number;start:number;end:number}>;
export type Identity=Readonly<{pcmSha256:string;samples:number;track:number;language:string;preprocessVersion:string;engineVersion:string;modelSha256:string;decodeOptions:readonly string[]}>;
export type ChunkPlan=Readonly<{schema:1;identity:Identity;key:string;chunks:readonly ChunkRange[]}>;

const hash=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex');
function samples(value:number){
 if(!Number.isSafeInteger(value)||value<1||value>MAX_SAMPLES)throw Error('invalid PCM sample count');
 return value;
}
function label(value:unknown,max=128):value is string{
 return typeof value==='string'&&value.length>0&&value.length<=max&&!/[\u0000-\u001f\u007f]/.test(value);
}
export function planChunks(total:number):ChunkRange[]{
 samples(total);
 const rows:ChunkRange[]=[];
 for(let coreStart=0;coreStart<total;coreStart+=CORE_SAMPLES){
  const coreEnd=Math.min(total,coreStart+CORE_SAMPLES);
  rows.push({index:rows.length,coreStart,coreEnd,start:Math.max(0,coreStart-PAD_SAMPLES),end:Math.min(total,coreEnd+PAD_SAMPLES)});
 }
 return rows;
}
// Caller supplies the exact validated PCM data bytes (not WAV headers).
// Streaming accepts arbitrary byte boundaries; length must match the declared
// sample count exactly. No network, decoding, or model execution occurs here.
export async function fingerprintPcm(data:AsyncIterable<Uint8Array>|Iterable<Uint8Array>,total:number):Promise<string>{
 const expected=samples(total)*2, h=createHash('sha256');let bytes=0;
 for await(const part of data){
  if(!(part instanceof Uint8Array))throw Error('invalid PCM bytes');
  bytes+=part.byteLength;
  if(bytes>expected)throw Error('PCM length mismatch');
  h.update(part);
 }
 if(bytes!==expected)throw Error('PCM length mismatch');
 return h.digest('hex');
}
export async function fingerprintModel(data:AsyncIterable<Uint8Array>|Iterable<Uint8Array>):Promise<string>{
 const h=createHash('sha256');let bytes=0;
 for await(const part of data){
  if(!(part instanceof Uint8Array))throw Error('invalid model bytes');
  bytes+=part.byteLength;
  if(bytes>5*1024*1024*1024)throw Error('model exceeds size bound');
  h.update(part);
 }
 if(bytes===0)throw Error('empty model');
 return h.digest('hex');
}
export function makePlan(input:Identity):ChunkPlan{
 if(!input||!SHA.test(input.pcmSha256)||!SHA.test(input.modelSha256)||
    !Number.isSafeInteger(input.track)||input.track<0||input.track>65535||
    !label(input.language,32)||!label(input.preprocessVersion)||!label(input.engineVersion)||
    !Array.isArray(input.decodeOptions)||input.decodeOptions.length>64||
    !input.decodeOptions.every(v=>label(v,256)))throw Error('invalid chunk identity');
 const identity:Identity={pcmSha256:input.pcmSha256,samples:samples(input.samples),track:input.track,
  language:input.language,preprocessVersion:input.preprocessVersion,engineVersion:input.engineVersion,
  modelSha256:input.modelSha256,decodeOptions:[...input.decodeOptions]};
 // Engine is intentionally fixed to whisper.cpp for this local-only version.
 const key=hash(JSON.stringify([1,'whisper.cpp',identity]));
 return {schema:1,identity,key,chunks:planChunks(identity.samples)};
}
export function checkPlan(value:ChunkPlan):ChunkPlan{
 const canonical=makePlan(value.identity);
 if(value.schema!==1||value.key!==canonical.key||JSON.stringify(value.chunks)!==JSON.stringify(canonical.chunks))
  throw Error('chunk plan mismatch');
 return canonical;
}
export function chunkKey(plan:ChunkPlan,index:number):string{
 const p=checkPlan(plan),range=p.chunks[index];
 if(!Number.isSafeInteger(index)||!range)throw Error('invalid chunk index');
 return hash(JSON.stringify([p.key,range]));
}
