import type { ReleaseReport } from './releases.ts';
import type { SourceMemory } from './source-memory.ts';
import type { MembershipHistoryView } from './membership-history.ts';
export type ChangeEvent={source:'ChatGPT'|'Codex'|'OpenAI 模型'|'会员政策';title:string;kind:'new-index'|'changed-index';date:string;precision:'day'|'timestamp'|'observation'};
export type SourceChangeStatus={source:string;state:'first'|'changed'|'unchanged'|'unavailable'|'not-collected'};
export type ChangeSummary={events:ChangeEvent[];sources:SourceChangeStatus[];truncated:boolean};
/** Compare fresh evidence against the last successful source only. An item disappearing
 * from a rolling window is never a removal, and first observations are not change events. */
export function summarizeChanges(report:ReleaseReport,previous?:SourceMemory,membership?:MembershipHistoryView):ChangeSummary{
 const events:ChangeEvent[]=[],sources:SourceChangeStatus[]=[];
 const pushState=(source:string,state:SourceChangeStatus['state'])=>sources.push({source,state});
 const compare=<T>(source:ChangeEvent['source'],current:readonly T[],old:readonly T[]|undefined,key:(n:T)=>string,event:(n:T,kind:ChangeEvent['kind'])=>ChangeEvent)=>{
  if(!old){pushState(source,'first');return;}
  const map=new Map(old.map(n=>[key(n),JSON.stringify(n)]));
  const start=events.length;
  for(const n of current){const before=map.get(key(n));if(before===undefined)events.push(event(n,'new-index'));else if(before!==JSON.stringify(n))events.push(event(n,'changed-index'));}
  pushState(source,events.length>start?'changed':'unchanged');
 };
 if(report.chatgpt?.ok)compare('ChatGPT',report.chatgpt.value.notes,previous?.chatgpt?.value.notes,n=>n.date+'\0'+n.title,(n,kind)=>({source:'ChatGPT',title:n.title,date:n.date,precision:'day',kind}));
 else pushState('ChatGPT',report.chatgpt?'unavailable':'not-collected');
 const codex=report.sources.find(s=>s.source.id==='codex'),saved=previous?.releases.find(s=>s.id==='codex');
 // Latest and recent are independent requests. Compare each against its own successful baseline.
 if(codex?.recent.ok){
  compare('Codex',codex.recent.value,saved?.recent?.value,n=>n.tag,(n,kind)=>({source:'Codex',title:n.tag+' · '+n.title,date:n.publishedAt,precision:'timestamp',kind}));
 }else pushState('Codex',codex?'unavailable':'not-collected');
 if(codex?.latest.ok){
  const old=saved?.latest?.value,n=codex.latest.value;
  if(!old)pushState('Codex 正式版','first');
  else if(JSON.stringify(n)!==JSON.stringify(old)){
   pushState('Codex 正式版','changed');
   if(!events.some(e=>e.source==='Codex'&&e.title===n.tag+' · '+n.title))events.push({source:'Codex',title:n.tag+' · '+n.title,date:n.publishedAt,precision:'timestamp',kind:n.tag===old.tag?'changed-index':'new-index'});
  }else pushState('Codex 正式版','unchanged');
 }else pushState('Codex 正式版',codex?'unavailable':'not-collected');
 if(report.models?.ok)compare('OpenAI 模型',report.models.value.items,previous?.models?.value.items,n=>n.date+'\0'+n.title,(n,kind)=>({source:'OpenAI 模型',title:n.title,date:n.date,precision:'day',kind}));
 else pushState('OpenAI 模型',report.models?'unavailable':'not-collected');
 for(const s of membership?.sources??[]){
  const state=s.change.state;
  pushState('会员 · '+s.current.id,state==='no-baseline'?'first':state);
  // Only summarize the observation; evidence text and non-collected items remain in membership details.
  if(state==='changed')events.push({source:'会员政策',title:s.current.id+'：证据索引变化（新增收录 '+(s.change.added?.length??0)+' 条，上次收录本次未收录 '+(s.change.removed?.length??0)+' 条）',date:membership!.checkedAt,precision:'observation',kind:'changed-index'});
 }
 events.sort((a,b)=>b.date.slice(0,10).localeCompare(a.date.slice(0,10))||a.source.localeCompare(b.source)||a.title.localeCompare(b.title));
 return {events:events.slice(0,80),sources,truncated:events.length>80};
}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const labels={first:'首次有效观测',changed:'索引变化',unchanged:'已比较索引，未发现新增或内容变化',unavailable:'本次采集失败','not-collected':'未采集'};
const dateLabel=(e:ChangeEvent)=>e.precision==='day'?e.date+'（公告日期）':new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(new Date(e.date))+(e.precision==='observation'?'（观测时间）':'（发布时间）');
export function renderChangeSummary(s:ChangeSummary){
 return '<section aria-label="情报变化时间线"><h2>情报变化时间线</h2><p class="muted">最近成功基线对比 · 仅表示证据索引中新发现或内容变化；不推断政策生效、公告撤回或个人账户权限。日期精度分别标注。</p><details><summary>各来源对比状态</summary><ul>'+s.sources.map(r=>'<li>'+esc(r.source)+' · '+labels[r.state]+'</li>').join('')+'</ul></details>'+
 (s.events.length?'<div class="table-scroll" tabindex="0" aria-label="情报变化表"><table class="change-table"><thead><tr><th>日期 / 时间</th><th>来源</th><th>观测变化</th></tr></thead><tbody>'+s.events.map(e=>'<tr><td>'+esc(dateLabel(e))+'</td><td>'+esc(e.source)+'</td><td><small>'+ (e.kind==='new-index'?'新收录':'内容变化')+'</small><p>'+esc(e.title)+'</p></td></tr>').join('')+'</tbody></table></div>':'<p class="muted">本次对比没有可列出的新增或内容变化；首次观测及失败来源见状态。</p>')+(s.truncated?'<p class="muted">最多展示 80 条变化。</p>':'')+'</section>';
}
