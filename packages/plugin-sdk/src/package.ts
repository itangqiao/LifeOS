import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { join, resolve, relative, sep } from 'node:path';
import { parseManifest, type PluginManifest } from './index.ts';

export const PACKAGE_FORMAT = 1;
export const LIMITS = { files: 256, fileBytes: 2*1024*1024, totalBytes: 8*1024*1024, documentBytes: 12*1024*1024 } as const;
export type PackageFile = { path: string; bytes: number; sha256: string; content: string };
export type PluginPackage = { format: 1; manifest: PluginManifest; files: PackageFile[] };
const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');
export function safePayloadPath(value: unknown): string {
  if(typeof value!=='string'||value.length>240||!value.startsWith('dist/'))throw new Error('invalid payload path');
  for(const part of value.split('/')){
    if(!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part)||part.endsWith('.')||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))throw new Error('unsafe payload path: '+value);
  }
  return value;
}
function object(v:unknown,keys:string[]):Record<string,unknown>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw new Error('invalid package object');
  return v as Record<string,unknown>;
}
export function parsePackage(input:unknown):PluginPackage{
  const p=object(input,['format','manifest','files']);
  if(p.format!==PACKAGE_FORMAT)throw new Error('unsupported package format');
  const manifest=parseManifest(p.manifest);
  if(!Array.isArray(p.files)||p.files.length>LIMITS.files)throw new Error('invalid file count');
  if(manifest.kind==='composite'&&p.files.length)throw new Error('composite package must be empty');
  const names=new Set<string>();let total=0;
  const files=p.files.map((raw):PackageFile=>{
    const f=object(raw,['path','bytes','sha256','content']);
    const path=safePayloadPath(f.path), lower=path.toLowerCase();
    if(names.has(lower)||[...names].some(n=>n.startsWith(lower+'/')||lower.startsWith(n+'/')))throw new Error('duplicate or conflicting payload path');
    names.add(lower);
    if(typeof f.bytes!=='number'||!Number.isSafeInteger(f.bytes)||f.bytes<0||f.bytes>LIMITS.fileBytes)throw new Error('invalid file size');
    total+=f.bytes;if(total>LIMITS.totalBytes)throw new Error('package exceeds total size');
    if(typeof f.content!=='string'||f.content.length!==4*Math.ceil(f.bytes/3)||typeof f.sha256!=='string'||! /^[0-9a-f]{64}$/.test(f.sha256))throw new Error('invalid payload encoding');
    const bytes=Buffer.from(f.content,'base64');
    if(bytes.length!==f.bytes||bytes.toString('base64')!==f.content||digest(bytes)!==f.sha256)throw new Error('payload integrity mismatch: '+path);
    return {path,bytes:f.bytes,sha256:f.sha256,content:f.content};
  });
  const exact=new Set(files.map(f=>f.path));
  for(const path of Object.values(manifest.entrypoints))if(!exact.has(safePayloadPath(path)))throw new Error('missing declared entrypoint: '+path);
  return {format:1,manifest,files};
}
export function decodePackage(bytes:Buffer):PluginPackage{
  if(bytes.length>LIMITS.documentBytes)throw new Error('package document too large');
  return parsePackage(JSON.parse(bytes.toString('utf8')));
}
async function boundedRead(path:string,limit:number):Promise<Buffer>{
  const stat=await lstat(path);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>limit)throw new Error('unsafe or oversized file: '+path);
  const data=await readFile(path);
  if(data.length>limit)throw new Error('file exceeds size limit');
  return data;
}
/** Trusted, quiescent local build directory only. Does not execute any package code. */
export async function packDirectory(directory:string):Promise<PluginPackage>{
  const requested=resolve(directory);
  if(!(await lstat(requested)).isDirectory())throw new Error('package root must be a real directory');
  // Canonicalize ancestor aliases (e.g. macOS /var -> /private/var).
  const root=await realpath(requested);
  const manifest=parseManifest(JSON.parse((await boundedRead(join(root,'manifest.json'),128*1024)).toString('utf8')));
  const files:PackageFile[]=[];let total=0;
  async function walk(dir:string){
    const st=await lstat(dir);if(!st.isDirectory()||st.isSymbolicLink()||await realpath(dir)!==dir)throw new Error('unsafe directory');
    for(const name of (await readdir(dir)).sort()){
      const path=join(dir,name), local=safePayloadPath(relative(root,path).split(sep).join('/'));
      const info=await lstat(path);
      if(info.isDirectory()&&!info.isSymbolicLink()){await walk(path);continue;}
      if(files.length>=LIMITS.files)throw new Error('too many files');
      const bytes=await boundedRead(path,Math.min(LIMITS.fileBytes,LIMITS.totalBytes-total));
      total+=bytes.length;files.push({path:local,bytes:bytes.length,sha256:digest(bytes),content:bytes.toString('base64')});
    }
  }
  if(manifest.kind!=='composite')await walk(join(root,'dist'));
  return parsePackage({format:1,manifest,files});
}
