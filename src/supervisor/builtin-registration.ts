import {builtinUiDigest,stageBuiltinUi} from '../builtin-ui/stage.ts';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
import {lstat,open,readdir,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {decodePackage} from '../../packages/plugin-sdk/src/package.ts';
import {builtinPipe,stageReadingRuntime} from './builtin-pipe.mjs';

const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const markerDigest='758fc3d079fc479ce35cc2a7a521697e1d624d30b7738a0fd371cd2126e3e81f';
export class ReadingRuntimeUnavailable extends Error {
  constructor(){super('无法验证知识精读运行包。请保留现有安装和数据，检查受信构建产物后重试。');}
}

// Fixed first-party image only. No environment or upload may select a
// release. A missing or invalid release never falls back to checkout files.
const shipped=resolve('dist','builtins',builtinPipe.id,'core');
const ui=join(shipped,'..','ui');
const runtime=join(shipped,'runtime');

async function checkContents(path:string,names:string[]){
  const s=await lstat(path);
  if(!s.isDirectory()||s.uid!==process.getuid?.()||(s.mode&0o077)||await realpath(path)!==path||
     (await readdir(path)).sort().join('/')!==names.sort().join('/'))throw new ReadingRuntimeUnavailable();
}

async function pinnedFile(path:string,digest:string){
  const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const s=await file.stat();
    if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid?.()||(s.mode&0o077)||s.size<1||s.size>256*1024)
      throw new ReadingRuntimeUnavailable();
    const bytes=Buffer.alloc(s.size);
    if((await file.read(bytes,0,s.size,0)).bytesRead!==s.size||
       (await file.stat()).size!==s.size||hash(bytes)!==digest)throw new ReadingRuntimeUnavailable();
    return bytes;
  }finally{await file.close();}
}

async function inspectShipped(){
  await checkContents(shipped,['marker.lifeos-plugin','runtime']);
  const bytes=await pinnedFile(join(shipped,'marker.lifeos-plugin'),markerDigest);
  const {manifest}=decodePackage(bytes);
  if(manifest.id!==builtinPipe.id||manifest.version!==builtinPipe.version)throw new ReadingRuntimeUnavailable();
  await checkContents(runtime,['package.json','release.json','server','subtitles.ts','worker.mjs']);
  await checkContents(join(runtime,'server'),['transcriber.ts']);
  // Authenticate the manifest before reading any digest. Paths are fixed.
  const metadata=JSON.parse((await pinnedFile(join(runtime,'release.json'),builtinPipe.digest)).toString('utf8'));
  const files=['package.json','server/transcriber.ts','subtitles.ts','worker.mjs'];
  if(metadata.files.length!==files.length)throw new ReadingRuntimeUnavailable();
  for(const [i,name] of files.entries()){
    const item=metadata.files[i];
    if(item.path!==name||(await pinnedFile(join(runtime,name),item.sha256)).length!==item.bytes)
      throw new ReadingRuntimeUnavailable();
  }
  return {bytes,sha256:hash(Buffer.from(JSON.stringify([markerDigest,builtinPipe.digest,await builtinUiDigest(ui)])))};
}

export async function readingPackage(){
  try{return await inspectShipped();}
  catch{throw new ReadingRuntimeUnavailable();}
}

export async function stageBuiltinReading(_stage:string,staged:string,installation:string){
  await readingPackage();
  // Validate the bytes actually copied and bind the new installation UUID.
  try{
    await stageReadingRuntime(join(staged,'runtime'),installation,runtime);
    await stageBuiltinUi(ui,staged);
  }
  catch{throw new ReadingRuntimeUnavailable();}
}
