import { randomUUID } from 'node:crypto';
import { mkdir,lstat,realpath,readdir,readFile,writeFile,rename,rm,link } from 'node:fs/promises';
import { resolve,join,dirname } from 'node:path';
import { MEMBERSHIP_SOURCES,readMembershipSnapshot,compareMembership,type MembershipSnapshot,type MembershipRecord,type MembershipChange } from './membership.ts';
const MAX_RECORDS=200,MAX_BYTES=1024*1024;
const ARCHIVE=/^membership-[a-f0-9-]{36}\.json$/;
const TEMP=/^\.membership-[a-f0-9-]{36}\.tmp$/;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
type Good=Extract<MembershipRecord,{status:'ok'}>;
type Baseline={checkedAt:string;record:Good};
export type MembershipHistoryView={checkedAt:string;attempts:number;sources:{current:MembershipRecord;baseline?:Baseline;change:MembershipChange}[]};

async function rootOf(location:string,create=true){
 if(create)await mkdir(resolve(location),{recursive:true,mode:0o700});
 const st=await lstat(resolve(location));if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe membership archive directory');
 return realpath(resolve(location));
}
async function records(root:string){
 const files=(await readdir(root)).filter(n=>!TEMP.test(n));
 if(files.some(n=>!ARCHIVE.test(n)))throw Error('unexpected file in dedicated membership archive');
 if(files.length>MAX_RECORDS)throw Error('membership archive exceeds 200 attempts; move older snapshots to a separate archive');
 const items:MembershipSnapshot[]=[];
 for(const name of files.sort()){
  const p=join(root,name),st=await lstat(p);
  if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>MAX_BYTES)throw Error('unsafe membership archive record');
  const bytes=await readFile(p);if(bytes.length>MAX_BYTES)throw Error('membership archive record too large');
  items.push(readMembershipSnapshot(JSON.parse(bytes.toString('utf8'))));
 }
 return items.sort((a,b)=>Date.parse(a.checkedAt)-Date.parse(b.checkedAt));
}
/** Append observations, including failed attempts. Never overwrite prior evidence. */
export async function appendMembershipAttempt(location:string,snapshot:MembershipSnapshot){
 const data=readMembershipSnapshot(snapshot),root=await rootOf(location),existing=await records(root);
 if(existing.length>=MAX_RECORDS)throw Error('membership archive is full; move older snapshots to a separate archive');
 const id=randomUUID(),temp=join(root,'.membership-'+id+'.tmp'),target=join(root,'membership-'+id+'.json');
 const bytes=JSON.stringify(data,null,2)+'\n';
 if(Buffer.byteLength(bytes)>MAX_BYTES)throw Error('membership archive record too large');
 try{
  await writeFile(temp,bytes,{flag:'wx',mode:0o600});
  // Random immutable filename; same-directory atomic publication.
  await rename(temp,target);
 }finally{await rm(temp,{force:true});}
 return target;
}
export async function readMembershipHistory(location:string){return records(await rootOf(location,false));}
/** Every source gets its own last successful observation strictly before the latest attempt. */
export function membershipHistoryView(history:readonly MembershipSnapshot[]):MembershipHistoryView{
 if(!history.length)throw Error('membership archive is empty');
 const sorted=[...history].sort((a,b)=>Date.parse(a.checkedAt)-Date.parse(b.checkedAt));
 const current=sorted.at(-1)!;
 const earlier=sorted.slice(0,-1).filter(s=>Date.parse(s.checkedAt)<Date.parse(current.checkedAt)).reverse();
 const sources=MEMBERSHIP_SOURCES.map(s=>{
  const r=current.sources.find(x=>x.id===s.id)!;
  let baseline:Baseline|undefined;
  for(const previous of earlier){
   const record=previous.sources.find((x):x is Good=>x.id===s.id&&x.status==='ok');
   if(record){baseline={checkedAt:previous.checkedAt,record};break;}
  }
  const change=compareMembership(baseline?{schema:1,checkedAt:baseline.checkedAt,sources:[baseline.record]}:undefined,{...current,sources:[r]})[0];
  return {current:r,...(baseline?{baseline}:{}),change};
 });
 return {checkedAt:current.checkedAt,attempts:sorted.length,sources};
}
/** Publish HTML without replacing an existing report. Output belongs outside the archive. */
export async function writeMembershipReport(output:string,html:string){
 const path=resolve(output);if(!path.endsWith('.html'))throw Error('report output must end in .html');
 const dir=dirname(path);await mkdir(dir,{recursive:true,mode:0o700});
 const temp=join(dir,'.membership-report-'+randomUUID()+'.tmp');
 try{await writeFile(temp,html,{flag:'wx',mode:0o600});await link(temp,path);}
 finally{await rm(temp,{force:true});}
 return path;
}
