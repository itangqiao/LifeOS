import { resolve,relative,isAbsolute } from 'node:path';
import { collectMembership } from './src/membership.ts';
import { appendMembershipAttempt,readMembershipHistory,membershipHistoryView,writeMembershipReport } from './src/membership-history.ts';
import { renderMembershipReport } from './src/membership-report.ts';
async function main(){
 const [mode,archive,output,...extra]=process.argv.slice(2);
 if(!['collect','report'].includes(mode)||!archive||!output||extra.length||!output.endsWith('.html'))throw Error('Usage: node --experimental-strip-types plugins/ai-intelligence/membership-history-cli.ts collect|report <dedicated-archive-dir> <new-report.html>');
 const rel=relative(resolve(archive),resolve(output));if(!rel||(!rel.startsWith('../')&&rel!=='..'&&!isAbsolute(rel)))throw Error('report must be outside archive directory');
 if(mode==='collect')await appendMembershipAttempt(archive,await collectMembership());
 const view=membershipHistoryView(await readMembershipHistory(archive));
 const path=await writeMembershipReport(output,renderMembershipReport(view));
 console.log(JSON.stringify({output:path,checkedAt:view.checkedAt,attempts:view.attempts,sources:view.sources.map(({current,baseline,change})=>({id:current.id,status:current.status,...(current.status==='error'?{error:current.error}:{count:current.evidence.length}),baselineAt:baseline?.checkedAt,change:change.state}))},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
