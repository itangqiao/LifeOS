import { createHash } from 'node:crypto';
import type { MembershipSnapshot } from './membership.ts';
import { membershipHistoryView } from './membership-history.ts';
import { rememberSources,type SourceMemory } from './source-memory.ts';
import { attemptReport,type ProductAttempt } from './product-history.ts';
import { summarizeChanges,renderChangeSummary,timelineStyles,type ChangeEvent,type SourceChangeStatus } from './change-summary.ts';
import type { ReleaseReport,Release } from './releases.ts';
export type DigestCandidate={id:string;observedAt:string;event:ChangeEvent};
export type DailyDigest={day:string;productAttempts:number;membershipAttempts:number;candidates:DigestCandidate[];sources:SourceChangeStatus[];truncated:boolean};
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const observationDay=(s:string)=>new Date(Date.parse(s)+8*3600000).toISOString().slice(0,10);
export function requireDay(s:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z'))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)throw Error('invalid digest calendar day');
 return s;
}
type Indexed={source:ChangeEvent['source'];title:string;date:string;id:string};
function index(report:ReleaseReport):Indexed[]{
 const rows:Indexed[]=[];
 const add=(source:Indexed['source'],title:string,date:string,payload:unknown)=>rows.push({source,title,date,id:hash([source,date,title,payload])});
 if(report.chatgpt?.ok)for(const n of report.chatgpt.value.notes)add('ChatGPT',n.title,n.date,n);
 if(report.models?.ok)for(const n of report.models.value.items)add('OpenAI 模型',n.title,n.date,n);
 const codex=report.sources.find(s=>s.source.id==='codex');
 const releases:Release[]=[...(codex?.latest.ok?[codex.latest.value]:[]),...(codex?.recent.ok?codex.recent.value:[])];
 for(const r of releases)add('Codex',r.tag+' · '+r.title,r.publishedAt,r);
 return rows;
}
/** Rebuild candidates deterministically over retained attempts, without sending anything.
 * First observations seed the seen set; only fresh evidence can produce a candidate.
 * Reappearance of identical evidence is suppressed, including across different dates. */
export function buildDailyDigest(day:string,products:readonly ProductAttempt[],membership:readonly MembershipSnapshot[]=[]):DailyDigest{
 requireDay(day);
 const seen=new Set<string>(),candidates:DigestCandidate[]=[],status=new Map<string,SourceChangeStatus>();
 let previous:SourceMemory|undefined,productAttempts=0,membershipAttempts=0,truncated=false;
 const add=(id:string,event:ChangeEvent,observedAt:string)=>{
  if(seen.has(id))return;
  seen.add(id);if(observationDay(observedAt)===day)candidates.push({id,event,observedAt});
 };
 const ordered=[...products].sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt));
 for(let i=0;i<ordered.length;i++){
  const at=ordered[i];if(i&&at.checkedAt<=ordered[i-1].checkedAt)throw Error('duplicate product observation time');
  const d=observationDay(at.checkedAt);if(d>day)break;
  const report=attemptReport(at),summary=summarizeChanges(report,previous),items=index(report);
  if(d===day){productAttempts++;for(const s of summary.sources)status.set(s.source,s);truncated ||= summary.truncated;}
  for(const event of summary.events){
   const matches=items.filter(x=>x.source===event.source&&x.title===event.title&&x.date===event.date);
   // Identical latest/recent records share an ID. If the payload differs, each observed revision can have a candidate.
   for(const item of matches)add(item.id,event,at.checkedAt);
  }
  for(const item of items)seen.add(item.id);
  previous=rememberSources(report,previous);
 }
 const members=[...membership].sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt));
 const counts=new Map<string,number>();for(const m of members)counts.set(m.checkedAt,(counts.get(m.checkedAt)??0)+1);
 const reliable:MembershipSnapshot[]=[];
 for(let i=0;i<members.length;i++){
  const m=members[i],d=observationDay(m.checkedAt);if(d>day)break;
  // Same-time attempts cannot be ordered into a reliable baseline; retain them as observations only.
  if(counts.get(m.checkedAt)!>1){
   if(d===day){membershipAttempts++;truncated=true;for(const s of m.sources)status.set('会员 · '+s.id,{source:'会员 · '+s.id,state:'not-collected'});}
   continue;
  }
  reliable.push(m);
  const view=membershipHistoryView(reliable);
  if(d===day)membershipAttempts++;
  for(const s of view.sources){
   const source='会员 · '+s.current.id,state=s.change.state;
   if(d===day)status.set(source,{source,state:state==='no-baseline'?'first':state});
   if(state==='changed'&&s.current.status==='ok'&&s.baseline){
    const id=hash(['membership',s.current.id,s.baseline.record.fingerprint,s.current.fingerprint]);
    add(id,{source:'会员政策',title:s.current.id+'：证据索引变化（新增收录 '+(s.change.added?.length??0)+' 条，上次收录本次未收录 '+(s.change.removed?.length??0)+' 条）',date:m.checkedAt,precision:'observation',kind:'changed-index'},m.checkedAt);
   }
  }
 }
 candidates.sort((a,b)=>b.observedAt.localeCompare(a.observedAt)||a.id.localeCompare(b.id));
 return {day,productAttempts,membershipAttempts,candidates:candidates.slice(0,200),sources:[...status.values()],truncated:truncated||candidates.length>200};
}
export function renderDailyDigest(d:DailyDigest){
 requireDay(d.day);
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI 每日情报</title><style>body{font:14px/1.6 system-ui,sans-serif;margin:0;padding:18px;background:#f4f6f8;color:#243044}main{max-width:1000px;margin:auto}section{background:white;border:1px solid #dde3ea;border-radius:8px;padding:16px}.muted,small{color:#64748b}*{box-sizing:border-box}.table-scroll{overflow-x:auto;max-width:100%}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:8px;border-bottom:1px solid #94a3b84d;vertical-align:top;overflow-wrap:anywhere}@media(max-width:520px){body{padding:10px}section{padding:12px}.table-scroll table{min-width:420px}}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section{background:#1f2937;border-color:#374151}.muted,small{color:#a3b0c1}}'+timelineStyles+'</style></head><body><main><h1>AI 每日情报 · '+d.day+'</h1><p>北京时间观测日 · 产品采集 '+d.productAttempts+' 次 · 会员采集 '+d.membershipAttempts+' 次 · 去重变化 '+d.candidates.length+' 条</p><p class="muted">依据保留的本地档案；同一证据或会员指纹转换重复出现时仅列首次识别。首次有效观测建立基线；本报告不发送通知。'+(!d.productAttempts&&!d.membershipAttempts?'当天没有采集记录。':'')+(d.truncated?'部分索引、同时间观测或候选超出可安全比较范围。':'')+'</p>'+renderChangeSummary({events:d.candidates.map(c=>c.event),sources:d.sources,truncated:false})+'</main></body></html>';
}
