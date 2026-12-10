import { FilesystemSupervisor } from '../../../src/supervisor/filesystem.ts';
import type { ReleaseReport } from './releases.ts';
import { collectIntelligence } from './chatgpt-notes.ts';
import { buildIntelligencePackage } from './report.ts';
export async function refreshIntelligence(manager:FilesystemSupervisor,manifest:unknown,collect:()=>Promise<ReleaseReport>=collectIntelligence){
 const plan=await manager.staticRefreshPlan('ai.intelligence');
 const report=await collect();
 if(report.sources.length!==2||report.sources.some(s=>!s.latest.ok||!s.recent.ok))throw Error('refresh requires all four release requests to succeed; existing snapshot retained');
 if(report.chatgpt&&!report.chatgpt.ok)throw Error('ChatGPT release notes collection failed; existing snapshot retained');
 const pkg=buildIntelligencePackage(report,manifest);
 if(pkg.manifest.id!==plan.id)throw Error('intelligence manifest identity mismatch');
 const result=await manager.refreshStaticPage(Buffer.from(JSON.stringify(pkg)),plan);
 return {...result,checkedAt:report.checkedAt,...(report.chatgpt?{chatgpt:report.chatgpt.ok?'ok':report.chatgpt.error}:{}),sources:report.sources.map(s=>({id:s.source.id,latest:s.latest.ok?'ok':s.latest.error,recent:s.recent.ok?'ok':s.recent.error}))};
}
