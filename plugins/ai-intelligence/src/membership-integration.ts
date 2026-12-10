import { lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { readMembershipHistory,membershipHistoryView,type MembershipHistoryView } from './membership-history.ts';
export function membershipArgs(args:string[]){
 if(!args.length)return undefined;
 if(args.length!==2||args[0]!=='--membership-history'||!args[1]||args[1].startsWith('--'))throw Error('expected --membership-history <archive-dir>');
 return args[1];
}
/** Read saved evidence only. Missing default archive is a legacy no-membership run.
 * An explicitly selected or existing archive must validate, even when all sources failed. */
export async function loadMembershipView(location?:string):Promise<MembershipHistoryView|undefined>{
 const path=resolve(location??'.lifeos/membership-history');
 try{
  const st=await lstat(path);if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe membership archive directory');
 }catch(e){if(!location&&(e as NodeJS.ErrnoException)?.code==='ENOENT')return undefined;throw e;}
 return membershipHistoryView(await readMembershipHistory(path));
}
