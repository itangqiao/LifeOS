import type { ProductAttempt } from './product-history.ts';
import type { MembershipSnapshot } from './membership.ts';
import { observationDay } from './daily-digest.ts';
export type HistoryDay={day:string;productAttempts:number;membershipAttempts:number;successes:number;failures:number;notCollected:number};
export function historyIndex(products:readonly ProductAttempt[],members:readonly MembershipSnapshot[]):HistoryDay[]{
 const days=new Map<string,HistoryDay>();
 function at(time:string){
  const day=observationDay(time);let row=days.get(day);
  if(!row){row={day,productAttempts:0,membershipAttempts:0,successes:0,failures:0,notCollected:0};days.set(day,row);}
  return row;
 }
 for(const a of products){const row=at(a.checkedAt);row.productAttempts++;for(const state of Object.values(a.states)){if(state==='ok')row.successes++;else if(state==='error')row.failures++;else row.notCollected++;}}
 for(const a of members){const row=at(a.checkedAt);row.membershipAttempts++;for(const s of a.sources){if(s.status==='ok')row.successes++;else row.failures++;}}
 return [...days.values()].sort((a,b)=>b.day.localeCompare(a.day));
}
export function renderHistoryIndex(days:readonly HistoryDay[]){
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI 情报历史档案</title><style>body{font:14px/1.6 system-ui,sans-serif;margin:0;padding:18px;background:#f4f6f8;color:#243044}main{max-width:1000px;margin:auto}h1{font-size:22px;margin:0}section{background:white;border:1px solid #dde3ea;border-radius:8px;padding:16px;margin-top:12px}table{width:100%;border-collapse:collapse;text-align:right}td,th{padding:9px 6px;border-bottom:1px solid #94a3b84d}td:first-child,th:first-child{text-align:left}.table{overflow-x:auto}.muted{color:#64748b}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section{background:#1f2937;border-color:#374151}.muted{color:#a3b0c1}}</style></head><body><main><h1>AI 情报历史档案</h1><p class="muted">北京时间观测日 · '+days.length+' 个有采集记录的日期 · 选择日期通过离线 report 命令回看。成功与失败为请求次数，包含历史兼容来源；不代表更新条数。</p><section class="table"><table><thead><tr><th>观测日期</th><th>产品采集</th><th>会员采集</th><th>成功请求</th><th>失败请求</th><th>未采集</th></tr></thead><tbody>'+days.map(r=>'<tr><td>'+r.day+'</td><td>'+r.productAttempts+'</td><td>'+r.membershipAttempts+'</td><td>'+r.successes+'</td><td>'+r.failures+'</td><td>'+r.notCollected+'</td></tr>').join('')+'</tbody></table>'+(!days.length?'<p>暂无采集记录。</p>':'')+'</section><p class="muted">缺少某日记录只表示当前档案没有该日采集。原始档案不被改写，报告不联网。</p></main></body></html>';
}
