import { renderHistoryDashboard,type HistoryDashboard } from './history-dashboard.ts';
import { renderModelNotesContent } from './model-notes-report.ts';
import { renderChangeSummary,type ChangeSummary } from './change-summary.ts';
import { createHash } from 'node:crypto';
import { parsePackage,type PluginPackage } from '../../../packages/plugin-sdk/src/package.ts';
import { CHATGPT_NOTES_URL } from './chatgpt-notes.ts';
import { renderMembershipContent } from './membership-report.ts';
import type { MembershipHistoryView } from './membership-history.ts';
import { rememberSources,sourceMemoryComment,type SourceMemory } from './source-memory.ts';
import type { ChatGPTNotes } from './chatgpt-notes.ts';
import type { ReleaseReport,Release } from './releases.ts';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const date=(s:string)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short',hourCycle:'h23'}).format(new Date(s));
function release(r:Release){
 return '<article><div class="row"><strong>'+esc(r.tag)+'</strong><span class="status">'+(r.prerelease?'预发布':'正式发布')+'</span></div><p>'+esc(r.title)+'</p><small>发布时间（北京时间）：'+esc(date(r.publishedAt))+'</small>'+(r.excerpt?'<details><summary>官方更新说明节选</summary><pre>'+esc(r.excerpt)+'</pre></details>':'')+'<p class="source">'+esc(r.url)+'</p></article>';
}
const historical=(at:string,content:string)=>'<div class="historical"><p class="muted">历史有效证据（非本次确认） · 成功采集（北京时间）：'+esc(date(at))+'</p>'+content+'</div>';
function recentBody(items:Release[],at:string){
 const cutoff=Date.parse(at)-24*3600000,selected=items.filter(r=>Date.parse(r.publishedAt)>=cutoff&&Date.parse(r.publishedAt)<=Date.parse(at));
 return selected.length?selected.map(release).join(''):'<p class="muted">该次返回的最近 10 条发布中，采集时点前 24 小时未发现记录。</p>';
}
function noteBody(v:ChatGPTNotes){
 return '<p class="muted">官方最新公告日期：'+esc(v.latestDate)+' · 采集时点最近 14 个日历日 · 公告日期未提供精确时间</p>'+
 (v.notes.length?v.notes.map(n=>'<article><small>'+esc(n.date)+'</small><p><strong>'+esc(n.title)+'</strong></p></article>').join(''):'<p class="muted">该次识别的官方日期分组中，最近 14 个日历日未发现更新。</p>')+
 (v.truncated?'<p class="muted">最多显示 40 条标题，更多内容请核查官方原文。</p>':'');
}
export function renderReport(report:ReleaseReport,membership?:MembershipHistoryView,memory:SourceMemory=rememberSources(report),changes?:ChangeSummary,history?:HistoryDashboard){
 const sections=report.sources.map(s=>{
  const old=memory.releases.find(r=>r.id===s.source.id);
  const recentHtml=s.recent.ok?recentBody(s.recent.value,report.checkedAt):'<p class="error">最近发布采集失败：'+esc(s.recent.error)+'</p>'+(old?.recent?historical(old.recent.checkedAt,recentBody(old.recent.value,old.recent.checkedAt)):'');
  const latestHtml=s.latest.ok?release(s.latest.value):'<p class="error">正式版采集失败：'+esc(s.latest.error)+'</p>'+(old?.latest?historical(old.latest.checkedAt,release(old.latest.value)):'');
  return '<section><h2>'+esc(s.source.name)+'</h2><p class="source">来源：https://github.com/'+esc(s.source.repo)+'/releases</p><h3>最新正式发布</h3>'+latestHtml+'<h3>过去 24 小时 · 最近发布</h3>'+recentHtml+'</section>';
 });
 const c=report.chatgpt;
 const chatgpt=c?'<section><h2>ChatGPT 产品更新</h2><p class="source">来源：'+CHATGPT_NOTES_URL+'</p>'+
 (c.ok?noteBody(c.value):'<p class="error">ChatGPT 公告采集失败：'+esc(c.error)+'</p>'+(memory.chatgpt?historical(memory.chatgpt.checkedAt,noteBody(memory.chatgpt.value)):''))+'</section>':'';
 const m=report.models;
 const models=m?'<section aria-label="模型情报">'+(m.ok?renderModelNotesContent(m.value):'<h2>OpenAI 模型动态</h2><p class="error">模型公告采集失败：'+esc(m.error)+'</p>'+(memory.models?historical(memory.models.checkedAt,renderModelNotesContent(memory.models.value)):'<p class="muted">暂无成功基线。</p>'))+'</section>':'';
 const requests=report.sources.flatMap(s=>[s.latest,s.recent]);
 const successes=requests.filter(x=>x.ok).length+(c?.ok?1:0)+(m?.ok?1:0),total=requests.length+(c?1:0)+(m?1:0);
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>AI 产品情报</title><style>*{box-sizing:border-box}body{font:14px/1.6 system-ui,sans-serif;color:#1e293b;background:#f4f6f8;margin:0;padding:18px}main{max-width:1120px;min-width:0;margin:auto}section,article{min-width:0;overflow-wrap:anywhere} .overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0}.overview div{background:white;border:1px solid #e2e8f0;border-radius:8px;padding:12px}.overview strong{display:block;font-size:20px;line-height:1.3}.overview small{display:block}.table-scroll{overflow-x:auto;max-width:100%}summary:focus-visible{outline:2px solid #3b82f6;outline-offset:3px}h1{font-size:22px;margin:0 0 6px}h2{font-size:17px;margin:0 0 6px}h3{font-size:14px;margin:18px 0 8px}p{margin:6px 0}.meta,.muted,small,.source{color:#64748b}.source{font-size:12px;overflow-wrap:anywhere}section{background:white;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin:12px 0}article{border-bottom:1px solid #e2e8f0;padding:10px 0}article:last-child{border:0}.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.status{background:#eef2f6;border-radius:4px;padding:2px 6px;font-size:12px}.error{color:#a13826}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:8px 0}summary{cursor:pointer;color:#315c87;padding:6px 0} .history-dashboard .history-table{overflow-x:auto}.history-dashboard table{width:100%;border-collapse:collapse;text-align:right}.history-dashboard th,.history-dashboard td{padding:8px;border-bottom:1px solid #94a3b84d;white-space:nowrap}.history-dashboard th:first-child,.history-dashboard td:first-child{text-align:left}.history-dashboard li{overflow-wrap:anywhere}.history-dashboard details{margin:10px 0} .model-notes table,.change-table{width:100%;border-collapse:collapse;text-align:left}.model-notes td,.model-notes th,.change-table td,.change-table th{padding:8px;border-bottom:1px solid #94a3b84d;vertical-align:top;overflow-wrap:anywhere} .membership-evidence header{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.membership-evidence .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.membership-evidence .stat{border:1px solid #94a3b84d;border-radius:6px;padding:10px}.membership-evidence .stat strong{display:block;font-size:18px}.membership-evidence li{overflow-wrap:anywhere}.membership-evidence .tags{font-size:12px;color:inherit;opacity:.75}.membership-evidence section{padding:12px}.membership-evidence details{margin:8px 0}@media(max-width:520px){body{padding:10px}section{padding:12px}.overview{gap:6px}.overview div{padding:8px}.overview strong{font-size:17px}.membership-evidence .stats{grid-template-columns:repeat(3,minmax(0,1fr))}.membership-evidence .stat{padding:6px;overflow-wrap:anywhere}.membership-evidence .stat strong{font-size:16px}.table-scroll table{min-width:420px}.history-dashboard td,.history-dashboard th{padding:6px}h1{font-size:20px}}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section,.overview div{background:#1f2937;border-color:#374151}article{border-color:#374151}.meta,.muted,small,.source{color:#a3b0c1}.status{background:#374151}.error{color:#fca5a5}summary{color:#93c5fd}}</style></head><body><main><h1>AI 产品情报</h1><p class="meta">采集时间（北京时间）：'+esc(date(report.checkedAt))+' · 成功请求 '+successes+'/'+total+'</p><div class="overview" aria-label="本次采集概览"><div><small>成功请求</small><strong>'+successes+'/'+total+'</strong></div><div><small>失败请求</small><strong>'+(total-successes)+'</strong></div><div><small>变化索引</small><strong>'+(changes?changes.events.length:'—')+'</strong></div></div><p class="muted">静态采集快照；官方 GitHub Releases，最近列表每个项目最多 10 条，可能遗漏更早发布。'+(c?'ChatGPT 使用官方日期与标题索引；Gemini CLI 为历史兼容源。':'暂不覆盖 ChatGPT 与 Gemini 网页产品更新。')+'来源地址可复制到浏览器核查。</p>'+(history?renderHistoryDashboard(history):'')+(changes?renderChangeSummary(changes):'')+chatgpt+models+(membership?'<section aria-label="会员情报档案">'+renderMembershipContent(membership)+'</section>':'')+sections.join('')+'</main>'+sourceMemoryComment(memory)+'</body></html>';
}
export function buildIntelligencePackage(report:ReleaseReport,manifest:unknown,membership?:MembershipHistoryView,memory?:SourceMemory,changes?:ChangeSummary,history?:HistoryDashboard):PluginPackage{
 if(!report.models?.ok&&!report.chatgpt?.ok&&!report.sources.some(s=>s.latest.ok||s.recent.ok))throw Error('all release requests failed; no new package generated');
 const bytes=Buffer.from(renderReport(report,membership,memory,changes,history),'utf8');
 return parsePackage({format:1,manifest,files:[{path:'dist/index.html',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),content:bytes.toString('base64')}]});
}
