import {createHash} from 'node:crypto';
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {packDirectory} from '../../packages/plugin-sdk/src/package.ts';
import {builtinPipe,stageReadingRuntime} from './builtin-pipe.mjs';

const root=resolve('plugins/knowledge-reading');
const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const markerDigest='758fc3d079fc479ce35cc2a7a521697e1d624d30b7738a0fd371cd2126e3e81f';
export class ReadingRuntimeUnavailable extends Error {
  constructor(){super('未找到可验证的知识精读运行包。请保留数据卸载旧版，再从内置目录安装知识精读。');}
}

// Preview binds both the exact static marker and host-pinned executable release.
// No plugin code, archive metadata or caller-selected path is imported here.
export async function readingPackage(){
  const pkg=await packDirectory(join(root,'host-package'));
  const bytes=Buffer.from(JSON.stringify(pkg));
  if(hash(bytes)!==markerDigest||pkg.manifest.id!==builtinPipe.id||pkg.manifest.version!==builtinPipe.version)
    throw new ReadingRuntimeUnavailable();
  const sha256=hash(Buffer.from(JSON.stringify([markerDigest,builtinPipe.digest])));
  return {bytes,sha256};
}

async function boundedSource(relative:string){
  const path=join(root,relative);
  const stat=await lstat(path);
  if(!stat.isFile()||stat.nlink!==1||stat.size<1||stat.size>256*1024)throw new ReadingRuntimeUnavailable();
  const data=await readFile(path);
  if(data.length!==stat.size)throw new ReadingRuntimeUnavailable();
  return data;
}

// Fixed first-party release transport. The supervisor independently checks
// the signed-off release digest, exact paths and every file before registration.
export async function stageBuiltinReading(stage:string,staged:string,installation:string){
  const dist=join(stage,'reading-release');
  const metadata=await boundedSource('runtime/release.json');
  if(hash(metadata)!==builtinPipe.digest)throw new ReadingRuntimeUnavailable();
  await mkdir(dist,{mode:0o700});
  await mkdir(join(dist,'server'),{mode:0o700});
  const put=(name:string,data:Buffer)=>writeFile(join(dist,name),data,{flag:'wx',mode:0o600});
  await put('release.json',metadata);
  await put('package.json',Buffer.from('{"private":true,"type":"module"}\n'));
  await put('server/transcriber.ts',await boundedSource('server/transcriber.ts'));
  await put('subtitles.ts',await boundedSource('subtitles.ts'));
  await put('worker.mjs',await boundedSource('runtime/worker.mjs'));
  await stageReadingRuntime(join(staged,'runtime'),installation,dist);
}
