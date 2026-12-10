import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

type Entry={area:'installed'|'business'; key:string};
type Journal={version:1; direction:'install'|'uninstall'; entries:Entry[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hash=/^[a-f0-9]{64}$/;
async function present(p:string){try{await lstat(p);return true;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return false;throw e;}}
async function dir(p:string){const s=await lstat(p);if(!s.isDirectory()||s.isSymbolicLink()||await realpath(p)!==p)throw Error('unsafe transaction directory');}
function validate(input:unknown):Journal{
 const j=input as Journal;
 if(!j||j.version!==1||!['install','uninstall'].includes(j.direction)||!Array.isArray(j.entries)||!j.entries.length||j.entries.length>1024)throw Error('invalid transaction journal');
 const seen=new Set<string>();
 for(const e of j.entries){
  if(!e||!['installed','business'].includes(e.area)||typeof e.key!=='string'||!hash.test(e.key)||seen.has(e.area+e.key))throw Error('invalid transaction entry');
  seen.add(e.area+e.key);
 }
 return j;
}
async function load(tx:string):Promise<Journal>{
 const path=join(tx,'journal.json');const st=await lstat(path);
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>256*1024)throw Error('unsafe transaction journal');
 return validate(JSON.parse(await readFile(path,'utf8')));
}
const locations=(root:string,tx:string,j:Journal,e:Entry)=>{
 const outside=join(root,e.area,e.key),inside=join(tx,e.area+'-'+e.key);
 return j.direction==='install'?{from:inside,to:outside}:{from:outside,to:inside};
};
async function dispose(root:string,tx:string){
 const name=tx.split('/').at(-1)!;
 if(!uuid.test(name))throw Error('invalid transaction identity');
 const garbage=join(root,'transactions','garbage-'+name);
 await rename(tx,garbage);await rm(garbage,{recursive:true,force:true});
}
async function settle(root:string,tx:string){
 await dir(tx);const j=await load(tx);
 const marker=join(tx,'committed');
 const committed=await present(marker);
 if(committed){const s=await lstat(marker);if(!s.isFile()||s.isSymbolicLink()||s.size!==0||s.nlink!==1)throw Error('invalid commit marker');}
 // Check the entire journal before mutating anything. An interrupted rollback is repeatable.
 const states=await Promise.all(j.entries.map(async e=>{
  const {from,to}=locations(root,tx,j,e);
  const a=await present(from),b=await present(to);
  if(a===b||(committed&&!b))throw Error('ambiguous transaction state; manual recovery required');
  await dir(a?from:to);return {from,to,moved:b};
 }));
 if(!committed)for(const s of states.reverse())if(s.moved)await rename(s.to,s.from);
 await dispose(root,tx);
}
/** Called only with the cooperative store lock held. Handles process interruption, not power loss. */
export async function recoverTransactions(root:string){
 const base=join(root,'transactions');await dir(base);
 for(const name of (await readdir(base)).sort()){
  const p=join(base,name);await dir(p);
  if(uuid.test(name))await settle(root,p);
  else if((name.startsWith('stage-')&&uuid.test(name.slice(6)))||(name.startsWith('garbage-')&&uuid.test(name.slice(8))))await rm(p,{recursive:true,force:true});
  else throw Error('unfinished transaction; manual recovery required');
 }
}
/** stage may populate only the new transaction directory; external changes begin after journal publication. */
export async function transact(root:string,direction:Journal['direction'],entries:Entry[],stage?:(dir:string)=>Promise<void>){
 const j=validate({version:1,direction,entries});
 const base=join(root,'transactions'),id=randomUUID(),staging=join(base,'stage-'+id),tx=join(base,id);
 await mkdir(staging,{mode:0o700});
 try{
  if(stage)await stage(staging);
  await writeFile(join(staging,'journal.json'),JSON.stringify(j),{flag:'wx',mode:0o600});
  for(const e of j.entries){const {from,to}=locations(root,staging,j,e);await dir(from);if(await present(to))throw Error('transaction destination already exists');}
  await rename(staging,tx);
 }catch(e){await rm(staging,{recursive:true,force:true});throw e;}
 try{
  for(const e of j.entries){const {from,to}=locations(root,tx,j,e);await rename(from,to);}
  await writeFile(join(tx,'committed'),'',{flag:'wx',mode:0o600});
 }catch(e){await settle(root,tx);throw e;}
 await settle(root,tx);
}
