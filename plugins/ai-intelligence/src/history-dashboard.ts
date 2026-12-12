import { readLocalInbox,renderLocalInbox,type InboxReceipt } from './local-inbox.ts';
import { lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { readProductHistory } from './product-history.ts';
import { readMembershipHistory } from './membership-history.ts';
import { historyIndex,type HistoryDay } from './history-index.ts';
import { buildDailyDigest,type DailyDigest } from './daily-digest.ts';
import { reviewDigest } from './review-ledger.ts';
export type HistoryOptions={membership?:string;products?:string;ledger?:string;inbox?:string};
export type HistoryDashboard={days:HistoryDay[];totalDays:number;latest?:DailyDigest;reviews?:Awaited<ReturnType<typeof reviewDigest>>;inbox?:InboxReceipt[];archive?:{digest:DailyDigest;reviews:Awaited<ReturnType<typeof reviewDigest>>;totalCandidates:number}[]};
const defaults={products:'.lifeos/product-history',membership:'.lifeos/membership-history',ledger:'.lifeos/intelligence-review',inbox:'.lifeos/intelligence-inbox'};
const absent=(e:unknown)=>(e as NodeJS.ErrnoException).code==='ENOENT';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function historyOptions(args:string[]):HistoryOptions{
 const options:HistoryOptions={},names={'--membership-history':'membership','--product-history':'products','--review-ledger':'ledger','--local-inbox':'inbox'} as const;
 for(let i=0;i<args.length;i+=2){
  const name=names[args[i] as keyof typeof names],value=args[i+1];
  if(!name||!value||value.startsWith('--')||options[name])throw Error('invalid or duplicate intelligence history option');
  options[name]=value;
 }
 return options;
}
async function exists(location:string,explicit:boolean){
 try{const st=await lstat(resolve(location));if(!st.isDirectory()||st.isSymbolicLink())throw Error('unsafe intelligence history directory');return true;}
 catch(e){if(!explicit&&absent(e))return false;throw e;}
}
/** Read only existing observations and review receipts. No collection or acknowledgement. */
export async function loadHistoryDashboard(options:HistoryOptions={}):Promise<HistoryDashboard|undefined>{
 const p=options.products??defaults.products,m=options.membership??defaults.membership,l=options.ledger??defaults.ledger;
 if(!await exists(p,!!options.products)){
  if(options.ledger||options.inbox)throw Error('review ledger requires a product history archive');
  return undefined;
 }
 const inboxPath=options.inbox??defaults.inbox;
 const inbox=await exists(inboxPath,!!options.inbox)?await readLocalInbox(inboxPath):undefined;
 const products=await readProductHistory(p),members=await exists(m,!!options.membership)?await readMembershipHistory(m):[];
 const days=historyIndex(products,members);
 if(!days.length)return {days:[],totalDays:0,...(inbox?{inbox}:{})};
 const latest=buildDailyDigest(days[0].day,products,members),reviews=await reviewDigest(l,latest);
 // Reuse the same deterministic digest builder. Bound older expanded details independently
 // of the existing 30-day index and preserve full counts with explicit truncation.
 const archive:NonNullable<HistoryDashboard['archive']>=[];
 for(const day of days.slice(1,7)){
  const full=buildDailyDigest(day.day,products,members);
  const digest={...full,candidates:full.candidates.slice(0,20)};
  archive.push({digest,totalCandidates:full.candidates.length,reviews:await reviewDigest(l,digest)});
 }
 return {days:days.slice(0,30),totalDays:days.length,latest,reviews,archive,...(inbox?{inbox}:{})};
}
const sourceLabels={first:'首次有效观测',changed:'索引变化',unchanged:'未发现索引变化',unavailable:'采集失败','not-collected':'未采集'};
function archiveDetails(view:HistoryDashboard){
 return (view.archive??[]).map(({digest:d,reviews,totalCandidates})=>'<details class="archive-day"><summary>'+esc(d.day)+' · 候选 '+totalCandidates+ (d.truncated?' 条（范围有限）':' 条')+'</summary><p class="muted">产品采集 '+d.productAttempts+' 次 · 会员采集 '+d.membershipAttempts+' 次</p>'+
  (reviews.length?'<ul>'+reviews.map(r=>'<li><strong>'+esc(r.candidate.event.source)+' · '+esc(r.candidate.event.title)+'</strong><p>'+ (r.state==='reviewed'?'已人工确认':'待人工确认')+' · 观测时间 '+esc(r.candidate.observedAt)+'</p><small>'+esc(r.candidate.event.date)+' · '+(r.candidate.event.precision==='day'?'公告日期':r.candidate.event.precision==='observation'?'观测时间':'发布时间')+'</small></li>').join('')+'</ul>':'<p class="muted">本归档日无可列出的候选。</p>')+
  (totalCandidates>20||d.truncated?'<p class="muted">索引存在截断或仅展示前 20 条历史候选；完整结果使用离线日报核查。</p>':'')+
  '<h4>各来源状态</h4><ul>'+d.sources.map(s=>'<li>'+esc(s.source)+' · '+sourceLabels[s.state]+'</li>').join('')+'</ul></details>').join('');
}
export function renderHistoryDashboard(view:HistoryDashboard){
 const rows=view.days.map(d=>'<tr><td>'+esc(d.day)+'</td><td>'+d.productAttempts+'</td><td>'+d.membershipAttempts+'</td><td>'+d.successes+'</td><td>'+d.failures+'</td><td>'+d.notCollected+'</td></tr>').join('');
 const review=view.reviews??[],pending=review.filter(r=>r.state==='pending').length;
 const latest=view.latest?'<h3>最近归档日 · '+esc(view.latest.day)+'</h3><p>变化候选 '+review.length+' · 待确认 '+pending+' · 已确认 '+(review.length-pending)+'</p>'+
 (review.length?'<details><summary>查看候选与确认状态</summary><ul>'+review.map(r=>'<li><strong>'+esc(r.candidate.event.source)+' · '+esc(r.candidate.event.title)+'</strong><p>'+ (r.state==='reviewed'?'已人工确认':'待人工确认')+' · 观测时间 '+esc(r.candidate.observedAt)+'</p><small>候选 ID：'+esc(r.candidate.id)+'</small></li>').join('')+'</ul></details>':'<p class="muted">本归档日无可列出的候选。</p>')+
 (view.latest.truncated?'<p class="muted">候选索引存在截断或不可靠观测，显示范围有限。</p>':''):'';
 return '<section id="intelligence-history" aria-label="历史档案与待确认情报" class="history-dashboard"><h2>历史档案与待确认情报</h2><p class="muted">本地已保存档案 · '+view.totalDays+' 个观测日 · 最多展示最近 30 日。独立于本页产品采集时间；请求次数包含历史兼容来源。人工确认不代表通知投递。</p>'+latest+
 (rows?'<details><summary>查看历史日期索引</summary><div class="history-table" tabindex="0" aria-label="历史日期表"><table><thead><tr><th>观测日期</th><th>产品采集</th><th>会员采集</th><th>成功</th><th>失败</th><th>未采集</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>':'<p class="muted">暂无归档观测。</p>')+
 '<h3>按日期浏览日报</h3><p class="muted">最近归档日见上方；其余最近 6 个观测日可展开，最多各展示 20 条候选。更早日期仅显示索引。</p>'+ (view.archive?.length?archiveDetails(view):'<p class="muted">暂无更早日报详情。</p>')+
 '<p class="muted">使用 daily-cli report 回看指定日的完整结果，history-review-cli list / ack 显式确认候选。本静态页面只读，确认后重新刷新报告。</p></section>'+(view.inbox?renderLocalInbox(view.inbox):'');
}
