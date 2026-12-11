import { planDiagnosticJob } from '../src/job-plan.ts';
import { previewLifecycle } from '../src/job-lifecycle.ts';
import type { ReceiptIdentity } from '../src/job-receipt.ts';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const enc=(x:unknown)=>escape(String(x));
type State='running'|'completed'|'failed'|'cancelled';
const names:Record<State,string>={running:'运行样例',completed:'完成样例',failed:'失败样例',cancelled:'取消样例'};
const states:State[]=['running','completed','failed','cancelled'];
const stageNames={pending:'等待',running:'执行中（样例）',ok:'完成',failed:'失败',interrupted:'中断'};
export function historyFixtures(){
 return states.map((state,index)=>{
  const request={schema:1,monitor:{schema:1,profile:'fixture-'+state,samples:3,egress:false},trigger:{kind:'manual'}};
  const plan=planDiagnosticJob(request),identity:ReceiptIdentity={runId:'fixture-'+state,installationId:'fixture-install',approvalId:'fixture-approval'};
  const events:Record<string,unknown>[]=[];
  const add=(type:string,extra:Record<string,unknown>={})=>events.push({sequence:events.length+1,at:new Date(Date.UTC(2026,0,index+1,0,0,events.length)).toISOString(),type,...extra});
  add('run-started');
  if(state==='completed'){for(const stage of plan.stages){add('stage-started',{stage:stage.id});add('stage-finished',{stage:stage.id,outcome:'ok'});}add('run-finished',{outcome:'completed'});}
  else{add('stage-started',{stage:'local'});if(state==='failed'){add('stage-finished',{stage:'local',outcome:'failed'});add('run-finished',{outcome:'failed'});}if(state==='cancelled')add('run-finished',{outcome:'cancelled'});}
  const raw={schema:1,...identity,digest:plan.digest,events};
  return {id:identity.runId,label:names[state],profile:plan.request.monitor.profile,plan,events,lifecycle:previewLifecycle(request,identity,raw)};
 }).reverse();
}
const shell=(title:string,content:string)=>'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+enc(title)+'</title><style>body{font:14px/1.6 system-ui,sans-serif;margin:0;padding:18px;background:#f4f6f8;color:#1e293b}main{max-width:1100px;margin:auto}section{min-width:0;background:white;border:1px solid #dce2e9;border-radius:8px;padding:16px;margin:12px 0}h1{font-size:22px}h2{font-size:17px}nav{display:flex;gap:16px;flex-wrap:wrap}a{color:#334155}p,code{overflow-wrap:anywhere}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;text-align:left}th,td{padding:8px;border-bottom:1px solid #dce2e9;overflow-wrap:anywhere}button{padding:8px;border:1px solid #aab7c6;border-radius:5px;background:#e2e8f0;color:#64748b}.actions{display:flex;flex-wrap:wrap;gap:8px}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section{background:#1f2937}a{color:#cbd5e1}}</style></head><body><main><h1>'+enc(title)+'</h1><nav><a href="/">诊断配置</a><a href="/history">任务历史样例</a></nav><p>离线固定模拟数据 · 与实际运行和私有历史档案完全隔离。</p>'+content+'</main></body></html>';
export function renderHistory(filter='all'):string{
 const rows=historyFixtures().filter(x=>filter==='all'||x.lifecycle.receipt.state===filter);
 return shell('诊断任务历史','<section><h2>任务列表</h2><nav aria-label="状态筛选">'+['all',...states].map(s=>'<a href="/history?state='+s+'"'+(s===filter?' aria-current="page"':'')+'>'+enc(s==='all'?'全部':names[s as State])+'</a>').join('')+'</nav><div class="scroll"><table><thead><tr><th>档案</th><th>状态</th><th>已结束阶段</th><th>最后样例事件 (UTC)</th><th>详情</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+enc(r.profile)+'</td><td>'+enc(r.label)+'</td><td>'+r.lifecycle.receipt.finishedStages+' / '+r.lifecycle.receipt.totalStages+'</td><td>'+enc(r.lifecycle.receipt.lastObservedAt??'—')+'</td><td><a href="/history/detail?id='+enc(r.id)+'">查看 '+enc(r.profile)+'</a></td></tr>').join('')+'</tbody></table></div></section>');
}
export function renderHistoryDetail(id:string):string|null{
 const row=historyFixtures().find(r=>r.id===id);if(!row)return null;
 const l=row.lifecycle,r=l.receipt;
 return shell('诊断任务详情','<section><h2>'+enc(row.profile)+'</h2><p>'+enc(row.label)+' · 已结束阶段 '+r.finishedStages+' / '+r.totalStages+'</p><p>配置摘要 <code>'+enc(r.digest)+'</code></p><div class="scroll"><table><thead><tr><th>阶段</th><th>样例状态</th></tr></thead><tbody>'+r.stages.map(s=>'<tr><td>'+enc(row.plan.stages.find(p=>p.id===s.id)?.label??s.id)+'</td><td>'+enc(stageNames[s.state])+'</td></tr>').join('')+'</tbody></table></div><details><summary>样例事件记录</summary><div class="scroll"><table><thead><tr><th>序号</th><th>时间 (UTC)</th><th>事件</th><th>阶段 / 结果</th></tr></thead><tbody>'+row.events.map(e=>'<tr><td>'+enc(e.sequence)+'</td><td>'+enc(e.at)+'</td><td>'+enc(e.type)+'</td><td>'+enc([e.stage,e.outcome].filter(Boolean).join(' / ')||'—')+'</td></tr>').join('')+'</tbody></table></div></details></section><section><h2>生命周期预检</h2><p>样例收据不构成实际停止证明或操作授权。</p><div class="actions"><button disabled>取消任务</button><button disabled>停用调度</button><button disabled>卸载插件</button></div><p>'+enc(l.cancel.reason)+'</p><p>'+enc(l.disable.reason)+'</p><p>'+enc(l.remove.reason)+'</p><ol>'+l.nextSteps.map(s=>'<li>'+enc(s)+'</li>').join('')+'</ol></section>');
}
