import {historyIndex} from './history-index.ts';
import {buildDailyDigest,observationDay,requireDay,type DigestCandidate} from './daily-digest.ts';
import {attemptReport,type ProductAttempt} from './product-history.ts';
import {MEMBERSHIP_SOURCES,type MembershipSnapshot} from './membership.ts';
import {CHATGPT_NOTES_URL} from './chatgpt-notes.ts';
import {MODEL_NOTES_URL} from './model-notes.ts';
import type {ChangeEvent} from './change-summary.ts';

const codex='https://github.com/openai/codex/releases';
type Source=ChangeEvent['source'];
type Link={label:string;url:string};
const memberLinks=MEMBERSHIP_SOURCES.map(s=>({label:s.id,url:s.url}));
export function officialLinks(source:Source):Link[]{
 switch(source){
  case 'ChatGPT':return [{label:'ChatGPT 官方更新说明',url:CHATGPT_NOTES_URL}];
  case 'Codex':return [{label:'Codex 官方版本列表',url:codex}];
  case 'OpenAI 模型':return [{label:'官方模型公告',url:MODEL_NOTES_URL}];
  case '会员政策':return memberLinks.map(s=>({...s}));
 }
}
type Fact={id:string;source:Source;title:string;detail?:string;date:string;precision:ChangeEvent['precision'];observedAt:string;links:Link[]};
export function buildIntelligenceProductView(products:readonly ProductAttempt[],members:readonly MembershipSnapshot[],day:string,now=new Date()){
 requireDay(day);
 const today=observationDay(now.toISOString()),days=historyIndex(products,members);
 if(day>today)throw Error('future observation date');
 const digest=buildDailyDigest(day,products,members);
 const selected=products.filter(p=>observationDay(p.checkedAt)===day).sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt)).at(-1);
 const membership=members.filter(m=>observationDay(m.checkedAt)===day).sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt));
 const latestMember=membership.at(-1);
 const ambiguous=!!latestMember&&membership.filter(m=>m.checkedAt===latestMember.checkedAt).length>1;
 const report=selected?attemptReport(selected):undefined;
 const facts:Fact[]=[];
 const add=(source:Source,title:string,date:string,precision:Fact['precision'],observedAt:string,detail?:string,links=officialLinks(source))=>{
  facts.push({id:'fact-'+facts.length,source,title,date,precision,observedAt,detail,links});
 };
 if(report?.chatgpt?.ok)for(const n of report.chatgpt.value.notes)add('ChatGPT',n.title,n.date,'day',report.checkedAt);
 if(report?.models?.ok)for(const n of report.models.value.items)add('OpenAI 模型',n.title,n.date,'day',report.checkedAt,n.kind);
 const release=report?.sources.find(s=>s.source.id==='codex');
 const rows=[...(release?.latest.ok?[release.latest.value]:[]),...(release?.recent.ok?release.recent.value:[])];
 const seen=new Set<string>();
 for(const n of rows){
  const key=JSON.stringify(n);if(seen.has(key))continue;seen.add(key);
  add('Codex',n.tag+' · '+n.title,n.publishedAt,'timestamp',report!.checkedAt,n.excerpt,[{label:'官方版本说明',url:n.url}]);
 }
 if(latestMember&&!ambiguous)for(const s of latestMember.sources)if(s.status==='ok')for(const e of s.evidence){
  add('会员政策',s.id+' · '+e.topics.join(' / '),latestMember.checkedAt,'observation',latestMember.checkedAt,e.text,[{label:'官方会员文档',url:MEMBERSHIP_SOURCES.find(x=>x.id===s.id)!.url}]);
 }
 const candidates=digest.candidates.map(c=>({...c,links:officialLinks(c.event.source)}));
 return {today,day,days,digest:{...digest,candidates},facts,factTruncated:!!(report?.chatgpt?.ok&&report.chatgpt.value.truncated||report?.models?.ok&&report.models.value.truncated||latestMember?.sources.some(s=>s.status==='ok'&&s.truncated)),ambiguousMembership:ambiguous};
}
export type IntelligenceProductView=ReturnType<typeof buildIntelligenceProductView>;
export type ProductReview={candidate:DigestCandidate;state:'reviewed'|'pending'};
/** Transport includes only confirmation state, never receipt paths or authority. */
export type IntelligenceProductResponse=IntelligenceProductView&{reviews:Record<string,ProductReview['state']>};
