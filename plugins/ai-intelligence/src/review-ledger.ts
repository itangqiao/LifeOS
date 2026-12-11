import { mkdir,lstat,realpath,readFile,writeFile,link,rm } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { observationDay,type DailyDigest,type DigestCandidate } from './daily-digest.ts';
export type ReviewReceipt={schema:1;id:string;day:string;observedAt:string;reviewedAt:string};
const validId=(id:string)=>/^[a-f0-9]{64}$/.test(id);
const iso=(s:unknown):s is string=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const absent=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
async function rootOf(location:string,create:boolean){
 const path=resolve(location);if(create)await mkdir(path,{recursive:true,mode:0o700});
 const st=await lstat(path);if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe review ledger directory');
 return realpath(path);
}
function candidate(digest:DailyDigest,id:string):DigestCandidate{
 if(!validId(id))throw Error('invalid candidate ID');
 const matches=digest.candidates.filter(c=>c.id===id);
 if(matches.length!==1||!iso(matches[0].observedAt)||observationDay(matches[0].observedAt)!==digest.day)throw Error('candidate not found in selected digest');
 return matches[0];
}
async function read(root:string,c:DigestCandidate,day:string):Promise<ReviewReceipt|undefined>{
 const path=join(root,c.id+'.json');
 try{
  const st=await lstat(path);if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>2048)throw Error('unsafe review receipt');
  const bytes=await readFile(path);if(bytes.length>2048)throw Error('oversized review receipt');
  const r=JSON.parse(bytes.toString('utf8')) as ReviewReceipt;
  if(!r||Object.keys(r).length!==5||r.schema!==1||r.id!==c.id||r.day!==day||r.observedAt!==c.observedAt||!iso(r.reviewedAt)||r.reviewedAt<r.observedAt)throw Error('invalid review receipt');
  return r;
 }catch(e){if(absent(e))return undefined;throw e;}
}
/** Explicit local acknowledgement only. No delivery claim or network side effect. */
export async function acknowledgeCandidate(location:string,digest:DailyDigest,id:string,now=()=>new Date()){
 const c=candidate(digest,id),reviewedAt=now().toISOString();
 if(reviewedAt<c.observedAt)throw Error('review time predates observation');
 const root=await rootOf(location,true);
 const existing=await read(root,c,digest.day);if(existing)return {created:false,receipt:existing};
 const receipt:ReviewReceipt={schema:1,id,day:digest.day,observedAt:c.observedAt,reviewedAt};
 const temp=join(root,'.review-'+randomUUID()+'.tmp'),target=join(root,id+'.json');
 try{
  await writeFile(temp,JSON.stringify(receipt)+'\n',{flag:'wx',mode:0o600});
  try{await link(temp,target);}catch(e){
   if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;
   const old=await read(root,c,digest.day);if(!old)throw Error('review receipt disappeared');return {created:false,receipt:old};
  }
 }finally{await rm(temp,{force:true});}
 return {created:true,receipt};
}
export async function reviewDigest(location:string,digest:DailyDigest){
 let root:string|undefined;
 try{root=await rootOf(location,false);}catch(e){if(!absent(e))throw e;}
 return Promise.all(digest.candidates.map(async c=>{
  candidate(digest,c.id);const receipt=root?await read(root,c,digest.day):undefined;
  return {candidate:c,state:receipt?'reviewed' as const:'pending' as const,...(receipt?{receipt}:{})};
 }));
}
