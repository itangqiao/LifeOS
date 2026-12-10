import type { Evidence } from './membership.ts';
import type { MembershipHistoryView } from './membership-history.ts';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const date=(s:string)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short',hourCycle:'h23'}).format(new Date(s));
const names={plus:'ChatGPT Plus',pro:'ChatGPT Pro',go:'ChatGPT Go',usage:'ChatGPT / Codex 用量政策'};
const topics={price:'价格',benefit:'权益',usage:'额度'};
const states={changed:'证据有变化',unchanged:'证据未变化',unavailable:'本次采集失败','no-baseline':'首次有效观测'};
function list(items:Evidence[]){return items.length?'<ul>'+items.map(e=>'<li><span class="tags">'+e.topics.map(t=>esc(topics[t])).join(' · ')+'</span><p>'+esc(e.text)+'</p></li>').join('')+'</ul>':'<p class="muted">无</p>';}
export function renderMembershipContent(view:MembershipHistoryView){
 const ok=view.sources.filter(s=>s.current.status==='ok').length,changed=view.sources.filter(s=>s.change.state==='changed').length;
 const sections=view.sources.map(({current,baseline,change})=>{
  const status='<span class="status '+(change.state==='unavailable'?'error':'')+'">'+states[change.state]+'</span>';
  const baselineText=baseline?'上次成功采集：'+esc(date(baseline.checkedAt)):'暂无更早成功基线';
  const info=current.status==='ok'?'<details open><summary>本次证据 · '+current.evidence.length+' 条</summary>'+list(current.evidence)+'</details>':
   '<p class="error">采集失败：'+esc(current.error)+'</p>'+(baseline?'<details><summary>历史有效证据（非当前确认） · '+baseline.record.evidence.length+' 条</summary>'+list(baseline.record.evidence)+'</details>':'');
  const diff=change.state==='changed'?'<details open><summary>证据差异</summary><h4>本次新增收录</h4>'+list(change.added??[])+'<h4>上次收录、本次未收录</h4>'+list(change.removed??[])+'<p class="muted">索引差异需核查原文；未收录不等于权益取消。</p></details>':'';
  const truncated=(current.status==='ok'&&current.truncated)||baseline?.record.truncated?'<p class="muted">至少一个证据索引有截断，差异可能不完整。</p>':'';
  return '<section><header><h3>'+names[current.id]+'</h3>'+status+'</header><p class="muted">'+baselineText+'</p><p class="source">'+esc(current.url)+'</p>'+truncated+diff+info+'</section>';
 }).join('');
 return '<div class="membership-evidence"><h2>ChatGPT 会员情报</h2><p class="muted">最近采集（北京时间）：'+esc(date(view.checkedAt))+'</p><div class="stats"><div class="stat">本次成功来源<strong>'+ok+'/'+view.sources.length+'</strong></div><div class="stat">证据变化来源<strong>'+changed+'</strong></div><div class="stat">归档尝试<strong>'+view.attempts+'</strong></div></div><p class="muted">公开文档证据索引。地区结算价格、账户剩余额度及政策生效日期需独立确认；来源地址可复制核查。</p>'+sections+'</div>';
}
export function renderMembershipReport(view:MembershipHistoryView){
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ChatGPT 会员情报</title><style>body{margin:0;background:#f4f6f8;color:#243044;font:14px/1.6 system-ui,sans-serif;padding:18px}main{max-width:1000px;margin:auto}h1{font-size:22px;margin:0}h2{font-size:16px;margin:0}h4{margin:12px 0 4px}p{margin:5px 0}section{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:16px;margin:12px 0}header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.stat{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:12px}.stat strong{display:block;font-size:22px}.muted,.source,.tags{color:#64748b}.source{overflow-wrap:anywhere;font-size:12px}.status{background:#eef2f6;border-radius:4px;padding:3px 7px}.error{color:#a13826}details{margin-top:12px}summary{cursor:pointer;font-weight:600}ul{padding-left:20px}li{margin:8px 0;overflow-wrap:anywhere}.tags{font-size:12px}@media(max-width:520px){.stats{grid-template-columns:1fr}}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section,.stat{background:#1f2937;border-color:#374151}.muted,.source,.tags{color:#a3b0c1}.status{background:#374151}.error{color:#fca5a5}}</style></head><body><main>'+renderMembershipContent(view)+'</main></body></html>';
}
