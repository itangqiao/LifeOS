import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { historyOptions,loadHistoryDashboard } from '../plugins/ai-intelligence/src/history-dashboard.ts';
import { loadMembershipView } from '../plugins/ai-intelligence/src/membership-integration.ts';
import { collectFullIntelligence } from '../plugins/ai-intelligence/src/full-collection.ts';
import { refreshIntelligenceResilient } from '../plugins/ai-intelligence/src/refresh.ts';
async function main(){
 const [confirm,...extra]=process.argv.slice(2);
 if(confirm!=='--confirm-local-refresh')throw Error('Usage: pnpm ai:intelligence:refresh --confirm-local-refresh [--membership-history <dir>] [--product-history <dir>] [--review-ledger <dir>] [--local-inbox <dir>]');
 const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
 const manager=new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'));
 const options=historyOptions(extra),membership=await loadMembershipView(options.membership),history=await loadHistoryDashboard(options);
 console.log(JSON.stringify(await refreshIntelligenceResilient(manager,manifest,collectFullIntelligence,membership,history),null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
