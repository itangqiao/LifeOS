// Build/test entry only. The host itself never creates or repairs a release.
import {lstat,mkdir,mkdtemp,realpath,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {packBundle,verifyBundle} from './bundle.mjs';

let parent=await realpath('.');
for(const name of ['dist','builtins','knowledge.reading']){
 parent=join(parent,name);
 try{await mkdir(parent,{mode:0o700});}
 catch(error){if(error.code!=='EEXIST')throw error;}
 const stat=await lstat(parent);
 if(!stat.isDirectory()||stat.uid!==process.getuid()||(stat.mode&0o022))
  throw Error('expected a trusted build directory');
}
const target=join(parent,'core');
const stage=await mkdtemp(join(parent,'.core-'));
try{
 const candidate=join(stage,'core');
 await packBundle(candidate);
 // Never replace an existing release. Concurrent builders may publish only
 // the same reviewed identity; stale/partial releases require a fresh build.
 try{await lstat(target);}
 catch(error){
  if(error.code!=='ENOENT')throw error;
  try{await rename(candidate,target);}
  catch(conflict){if(!['ENOTEMPTY','EEXIST'].includes(conflict.code))throw conflict;}
 }
 await verifyBundle(target);
}finally{await rm(stage,{recursive:true,force:true});}
