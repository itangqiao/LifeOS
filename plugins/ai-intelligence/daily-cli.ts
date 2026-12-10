import { resolve,relative,isAbsolute,dirname } from 'node:path';
import { mkdir,realpath } from 'node:fs/promises';
import { collectFullIntelligence } from './src/full-collection.ts';
import { appendProductAttempt,readProductHistory } from './src/product-history.ts';
import { readMembershipHistory,writeMembershipReport } from './src/membership-history.ts';
import { buildDailyDigest,observationDay,renderDailyDigest,requireDay } from './src/daily-digest.ts';
function outside(root:string,target:string){
 const r=relative(root,target);return !!r&&(r==='..'||r.startsWith('../')||isAbsolute(r));
}
async function main(){
 const [mode,archive,output,...args]=process.argv.slice(2);
 if(!['collect','report'].includes(mode)||!archive||!output||!output.endsWith('.html'))throw Error('Usage: daily-cli.ts collect <archive-dir> <new-report.html> [--membership-history <dir>] | report <archive-dir> <new-report.html> <YYYY-MM-DD> [--membership-history <dir>]');
 let day=mode==='report'?requireDay(args.shift()??''):undefined;
 if(args.length&&(args.length!==2||args[0]!=='--membership-history'||!args[1]))throw Error('invalid membership archive option');
 const root=resolve(archive),target=resolve(output);
 if(!outside(root,target))throw Error('report must be outside archive');
 if(args[1]&&!outside(resolve(args[1]),target))throw Error('report must be outside membership archive');
 const membership=args[1]?await readMembershipHistory(args[1]):[];
 if(mode==='collect'){const report=await collectFullIntelligence();await appendProductAttempt(root,report);day=observationDay(report.checkedAt);}
 const history=await readProductHistory(root);
 await mkdir(dirname(target),{recursive:true,mode:0o700});
 if(!outside(await realpath(root),joinPath(await realpath(dirname(target)),target))||args[1]&&!outside(await realpath(args[1]),joinPath(await realpath(dirname(target)),target)))throw Error('report must be outside archive');
 const digest=buildDailyDigest(day!,history,membership),path=await writeMembershipReport(target,renderDailyDigest(digest));
 console.log(JSON.stringify({path,day:digest.day,productAttempts:digest.productAttempts,membershipAttempts:digest.membershipAttempts,candidateCount:digest.candidates.length,candidateIds:digest.candidates.map(c=>c.id),sources:digest.sources,truncated:digest.truncated},null,2));
}
function joinPath(parent:string,target:string){return resolve(parent,target.split('/').at(-1)!);}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
