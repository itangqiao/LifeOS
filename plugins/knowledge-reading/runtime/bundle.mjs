// Build-only transport. No inputs other than the fresh destination. Never use
// an uploaded package or a digest in the exported directory as a trust anchor.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,mkdir,open,readdir,realpath,rm,writeFile} from 'node:fs/promises';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {decodePackage,packDirectory} from '../../../packages/plugin-sdk/src/package.ts';
import {packReadingRelease,verifyReadingRelease} from './release.mjs';

const runtimeDigest='a2bdc4d7db60fa86e11929daf689827153791ec0500a1a5e03dfaed652cd21ff';
const marker='marker.lifeos-plugin';
const source=fileURLToPath(new URL('../host-package/',import.meta.url));
const hash=data=>createHash('sha256').update(data).digest('hex');
// Core transport identity (installation also binds the UI policy): SHA256(JSON([marker SHA, runtime SHA])).
// A release change requires reviewing this pair independently of the payload.
const reviewed='01707625b93912ff4a0146e313b11be4532bd43587fe83a57a61c0dbf09e45f1';

export async function verifyBundle(root){
 const stat=await lstat(root);
 if(!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o077)||await realpath(root)!==root||
    (await readdir(root)).sort().join('/')!==marker+'/runtime')throw Error('invalid private bundle');
 const file=await open(join(root,marker),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=await file.stat();
  if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid()||(s.mode&0o077)||s.size<1||s.size>256*1024)
   throw Error('invalid marker file');
  const bytes=await file.readFile();
  if(bytes.length!==s.size||hash(JSON.stringify([hash(bytes),runtimeDigest]))!==reviewed)
   throw Error('unreviewed bundle');
  const {manifest}=decodePackage(bytes);
  if(manifest.id!=='knowledge.reading'||manifest.version!=='0.1.0')throw Error('bundle identity mismatch');
  await verifyReadingRelease(join(root,'runtime'),runtimeDigest);
  return {bytes,sha256:reviewed};
 }finally{await file.close();}
}

export async function packBundle(target){
 const path=resolve(target);
 const root=join(await realpath(dirname(path)),basename(path));
 const bytes=Buffer.from(JSON.stringify(await packDirectory(source)));
 await mkdir(root,{mode:0o700});
 try{
  await writeFile(join(root,marker),bytes,{mode:0o600,flag:'wx'});
  await packReadingRelease(join(root,'runtime'));
  return await verifyBundle(root);
 }catch(error){
  await rm(root,{recursive:true,force:true});
  throw error;
 }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==4||process.argv[2]!=='pack')throw Error('usage: node bundle.mjs pack NEW_PRIVATE_DIRECTORY');
 console.log((await packBundle(process.argv[3])).sha256);
}
