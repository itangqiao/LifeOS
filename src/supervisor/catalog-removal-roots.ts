import {createHash} from 'node:crypto';
import {lstat,mkdir,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
export type RemovalRoots={static:string;managed:string;runtime:string;approval:string};
const keys=['static','managed','runtime','approval'] as const;
function assertDistinct(paths:string[]){
 for(let i=0;i<paths.length;i++)for(let j=0;j<paths.length;j++)if(i!==j){
  const rel=relative(paths[i],paths[j]);
  if(!rel||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)))throw Error('removal registry roots must be distinct and non-overlapping');
 }
}
export function normalizeRemovalRoots(roots:RemovalRoots):RemovalRoots{
 const result={static:resolve(roots.static),managed:resolve(roots.managed),runtime:resolve(roots.runtime),approval:resolve(roots.approval)};
 assertDistinct(keys.map(k=>result[k]));return result;
}
/** Bind actual filesystem directory identity as well as configured/real path.
 * Call under catalog lock; resume never creates a missing peer directory.
 * This is owner-controlled cooperating-process protection, not a hostile
 * filesystem TOCTOU boundary or portable backup/restore authorization. */
export async function captureRemovalRootBinding(input:RemovalRoots,create=false){
 const roots=normalizeRemovalRoots(input),entries=[];
 for(const key of keys){
  const requested=roots[key];
  if(create)await mkdir(requested,{recursive:true,mode:0o700});
  let st;try{st=await lstat(requested,{bigint:true});}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')throw Error('removal registry root missing: '+key);throw e;}
  if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe removal registry root: '+key);
  const canonical=await realpath(requested),actual=await lstat(canonical,{bigint:true});
  if(!actual.isDirectory()||actual.dev!==st.dev||actual.ino!==st.ino)throw Error('removal registry root changed: '+key);
  entries.push({key,requested,canonical,device:st.dev.toString(),inode:st.ino.toString()});
 }
 assertDistinct(entries.map(e=>e.canonical));
 if(new Set(entries.map(e=>e.device+':'+e.inode)).size!==4)throw Error('aliased removal registry roots');
 return createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}
export async function assertRemovalRootBinding(roots:RemovalRoots,expected:string|undefined){
 if(!expected)throw Error('legacy removal journal lacks root binding; manual recovery required');
 if(await captureRemovalRootBinding(roots)!==expected)throw Error('removal registry root binding mismatch; manual recovery required');
}
export function boundRemovalToken(graphToken:string,rootBinding:string){
 return createHash('sha256').update(JSON.stringify({schema:2,graphToken,rootBinding})).digest('hex');
}
