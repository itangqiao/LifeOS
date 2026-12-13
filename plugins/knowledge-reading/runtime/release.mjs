// Build/verify a fixed first-party release before launching it. No manifest,
// caller path or uploaded archive can nominate a different executable.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,mkdir,open,readdir,rm,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const id='knowledge.reading';
const version='0.1.0';
const protocol='lifeos.knowledge.reading.transcribe.v1';
const paths=['package.json','server/transcriber.ts','subtitles.ts','worker.mjs'];
const location=dirname(fileURLToPath(import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

async function bytes(path,privateOwned=false){
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=await handle.stat();
  if(!s.isFile()||s.nlink!==1||s.size<1||s.size>256*1024||
      (privateOwned&&(s.uid!==process.getuid()||(s.mode&0o077)!==0)))
   throw Error('invalid release file');
  const b=await handle.readFile();
  if(b.length!==s.size)throw Error('release file changed while reading');
  return b;
 }finally{await handle.close();}
}
async function privateDirectory(path){
 const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)
  throw Error('invalid private release directory');
}
function manifest(files){
 return Buffer.from(JSON.stringify({id,version,protocol,entry:'worker.mjs',files:
  paths.map((path,i)=>({path,bytes:files[i].length,sha256:sha(files[i])}))})+'\n');
}
export async function packReadingRelease(target){
 target=resolve(target);
 const files=await Promise.all(paths.map(path=>path==='package.json'
  ?Buffer.from('{"private":true,"type":"module"}\n')
  :bytes(join(location,path==='worker.mjs'?path:'../'+path))));
 const metadata=manifest(files);
 // Atomic exclusive reservation. Only clean a directory this call created.
 await mkdir(target,{mode:0o700});
 try{
  await mkdir(join(target,'server'),{mode:0o700});
  for(let i=0;i<paths.length;i++)await writeFile(join(target,paths[i]),files[i],{mode:0o600,flag:'wx'});
  await writeFile(join(target,'release.json'),metadata,{mode:0o600,flag:'wx'});
  return sha(metadata);
 }catch(error){
  await rm(target,{recursive:true,force:true});
  throw error;
 }
}
export async function verifyReadingRelease(target,expectedSha256){
 if(typeof expectedSha256!=='string'||!/^[a-f0-9]{64}$/.test(expectedSha256))
  throw Error('trusted release digest required');
 await privateDirectory(target);
 await privateDirectory(join(target,'server'));
 const top=(await readdir(target)).sort().join('/');
 const nested=(await readdir(join(target,'server'))).sort().join('/');
 if(top!=='package.json/release.json/server/subtitles.ts/worker.mjs'||nested!=='transcriber.ts')
  throw Error('unexpected release contents');
 const expected=await bytes(join(target,'release.json'),true);
 if(sha(expected)!==expectedSha256)throw Error('untrusted release manifest digest');
 const actual=manifest(await Promise.all(paths.map(path=>bytes(join(target,path),true))));
 if(!actual.equals(expected))throw Error('release file digest mismatch');
 return join(resolve(target),'worker.mjs');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.length!==4||process.argv[2]!=='pack')throw Error('usage: node release.mjs pack NEW_PRIVATE_DIRECTORY');
 console.log(await packReadingRelease(process.argv[3]));
}
