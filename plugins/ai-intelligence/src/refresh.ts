import type { HistoryDashboard } from './history-dashboard.ts';
import { summarizeChanges } from './change-summary.ts';
import { createHash } from 'node:crypto';
import { readSourceMemory,rememberSources,requireFallbacks } from './source-memory.ts';
import { FilesystemSupervisor } from '../../../src/supervisor/filesystem.ts';
import type { MembershipHistoryView } from './membership-history.ts';
import type { ReleaseReport } from './releases.ts';
import { collectIntelligence } from './chatgpt-notes.ts';
import { buildIntelligencePackage } from './report.ts';
export async function refreshIntelligence(manager:FilesystemSupervisor,manifest:unknown,collect:()=>Promise<ReleaseReport>=collectIntelligence,membership?:MembershipHistoryView){
 const plan=await manager.staticRefreshPlan('ai.intelligence');
 const report=await collect();
 if(report.sources.length!==2||report.sources.some(s=>!s.latest.ok||!s.recent.ok))throw Error('refresh requires all four release requests to succeed; existing snapshot retained');
 if(report.models&&!report.models.ok)throw Error('model notes collection failed; existing snapshot retained');
 if(report.chatgpt&&!report.chatgpt.ok)throw Error('ChatGPT release notes collection failed; existing snapshot retained');
 const pkg=buildIntelligencePackage(report,manifest,membership);
 if(pkg.manifest.id!==plan.id)throw Error('intelligence manifest identity mismatch');
 const result=await manager.refreshStaticPage(Buffer.from(JSON.stringify(pkg)),plan);
 return {...result,checkedAt:report.checkedAt,...(membership?{membershipCheckedAt:membership.checkedAt,membershipSources:membership.sources.map(s=>({id:s.current.id,status:s.current.status,change:s.change.state}))}:{}),...(report.chatgpt?{chatgpt:'ok'}:{}),sources:report.sources.map(s=>({id:s.source.id,latest:s.latest.ok?'ok':s.latest.error,recent:s.recent.ok?'ok':s.recent.error}))};
}

/** Source-level partial refresh; CAS against exactly the page used for fallback evidence.
 * Legacy strict API remains available. Never substitute historical evidence for a fresh success. */
export async function refreshIntelligenceResilient(manager:FilesystemSupervisor,manifest:unknown,collect:()=>Promise<ReleaseReport>=collectIntelligence,membership?:MembershipHistoryView,history?:HistoryDashboard){
 const plan=await manager.staticRefreshPlan('ai.intelligence');
 const old=await manager.preview(plan.id);
 if(createHash('sha256').update(old.html).digest('hex')!==plan.sha256)throw Error('stale page content; generate a new refresh plan');
 const previous=readSourceMemory(old.html),report=await collect();
 if(!report.models&&previous?.models)throw Error('model collection missing; existing snapshot retained');
 if(!report.chatgpt&&previous?.chatgpt)throw Error('ChatGPT collection missing; existing snapshot retained');
 const memory=rememberSources(report,previous);
 requireFallbacks(report,memory);
 const changes=summarizeChanges(report,previous,membership);
 const pkg=buildIntelligencePackage(report,manifest,membership,memory,changes,history);
 if(pkg.manifest.id!==plan.id)throw Error('intelligence manifest identity mismatch');
 const result=await manager.refreshStaticPage(Buffer.from(JSON.stringify(pkg)),plan);
 return {...result,checkedAt:report.checkedAt,changeCount:changes.events.length,...(report.models?{models:report.models.ok?{status:'fresh'}:memory.models?{status:'historical',error:report.models.error,lastSuccessAt:memory.models.checkedAt}:{status:'unavailable',error:report.models.error}}:{}),...(membership?{membershipCheckedAt:membership.checkedAt}:{}),
  ...(report.chatgpt?{chatgpt:report.chatgpt.ok?{status:'fresh'}:{status:'historical',error:report.chatgpt.error,lastSuccessAt:memory.chatgpt!.checkedAt}}:{}),
  sources:report.sources.map(s=>{
   const saved=memory.releases.find(x=>x.id===s.source.id)!;
   return {id:s.source.id,latest:s.latest.ok?{status:'fresh'}:{status:'historical',error:s.latest.error,lastSuccessAt:saved.latest!.checkedAt},
    recent:s.recent.ok?{status:'fresh'}:{status:'historical',error:s.recent.error,lastSuccessAt:saved.recent!.checkedAt}};
  })};
}
