import { resolve,relative,isAbsolute,dirname,basename } from 'node:path';
import { mkdir,realpath,lstat } from 'node:fs/promises';
import { readProductHistory } from './src/product-history.ts';
import { readMembershipHistory,writeMembershipReport } from './src/membership-history.ts';
import { buildDailyDigest,requireDay } from './src/daily-digest.ts';
import { historyIndex,renderHistoryIndex } from './src/history-index.ts';
import { acknowledgeCandidate,reviewDigest } from './src/review-ledger.ts';
function outside(root:string,target:string){const r=relative(root,target);return !!r&&(r==='..'||r.startsWith('../')||isAbsolute(r));}
async function canonicalNew(path:string):Promise<string>{
 try{const s=await lstat(path);if(s.isSymbolicLink())throw Error('unsafe symbolic destination');return await realpath(path);}
 catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return resolve(await canonicalNew(dirname(path)),basename(path));}
}
async function main(){
 const [mode,archive,location,...args]=process.argv.slice(2);
 if(!['index','list','ack'].includes(mode)||!archive||!location)throw Error('Usage: history-review-cli.ts index <archive> <new-index.html> [--membership-history <dir>] | list <archive> <ledger-dir> <day> [--membership-history <dir>] | ack <archive> <ledger-dir> <day> <candidate-id> --confirm-review [--membership-history <dir>]');
 const day=mode==='index'?undefined:requireDay(args.shift()??''),id=mode==='ack'?args.shift():undefined;
 if(mode==='ack'&&args.shift()!=='--confirm-review')throw Error('explicit review confirmation required');
 if(args.length&&(args.length!==2||args[0]!=='--membership-history'||!args[1]))throw Error('invalid membership archive option');
 const root=await realpath(resolve(archive)),membershipRoot=args[1]?await realpath(resolve(args[1])):undefined,dest=resolve(location),canonical=await canonicalNew(dest);
 for(const source of [root,...(membershipRoot?[membershipRoot]:[])]){
  if(!outside(source,canonical)||mode!=='index'&&!outside(canonical,source))throw Error('review/index destination must be separate from history archives');
 }
 const products=await readProductHistory(archive),members=args[1]?await readMembershipHistory(args[1]):[];
 if(mode==='index'){
  const days=historyIndex(products,members),path=await writeMembershipReport(dest,renderHistoryIndex(days));
  console.log(JSON.stringify({path,days:days.length},null,2));return;
 }
 const digest=buildDailyDigest(day!,products,members);
 if(mode==='ack'){
  if(!id)throw Error('candidate ID required');
  console.log(JSON.stringify(await acknowledgeCandidate(dest,digest,id),null,2));return;
 }
 const items=await reviewDigest(dest,digest);
 console.log(JSON.stringify({day,items,pending:items.filter(i=>i.state==='pending').length,truncated:digest.truncated},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
