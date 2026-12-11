import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { historyOptions,loadHistoryDashboard } from '../plugins/ai-intelligence/src/history-dashboard.ts';
import { loadMembershipView } from '../plugins/ai-intelligence/src/membership-integration.ts';
import { collectFullIntelligence } from '../plugins/ai-intelligence/src/full-collection.ts';
import { summarizeChanges } from '../plugins/ai-intelligence/src/change-summary.ts';
import { buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
async function main(){
 const [output,...extra]=process.argv.slice(2);
 if(!output||!output.endsWith('.lifeos-plugin'))throw Error('Usage: pnpm ai:intelligence <output.lifeos-plugin> [--membership-history <dir>] [--product-history <dir>] [--review-ledger <dir>] [--local-inbox <dir>]');
 const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
 const options=historyOptions(extra),membership=await loadMembershipView(options.membership),history=await loadHistoryDashboard(options);
 const report=await collectFullIntelligence(),pkg=buildIntelligencePackage(report,manifest,membership,undefined,summarizeChanges(report,undefined,membership),history);
 const path=resolve(output);await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({path,checkedAt:report.checkedAt,...(membership?{membershipCheckedAt:membership.checkedAt,membershipSources:membership.sources.map(s=>({id:s.current.id,status:s.current.status,change:s.change.state}))}:{}),models:report.models?.ok?'ok':report.models?.error??'not collected',chatgpt:report.chatgpt?.ok?'ok':report.chatgpt?.error??'not collected',sources:report.sources.map(s=>({id:s.source.id,latest:s.latest.ok?'ok':s.latest.error,recent:s.recent.ok?'ok':s.recent.error}))},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
