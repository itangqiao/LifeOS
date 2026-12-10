import { createHash } from 'node:crypto';
export const MEMBERSHIP_SOURCES=[
 {id:'plus',url:'https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus',title:/ChatGPT Plus/i},
 {id:'pro',url:'https://help.openai.com/en/articles/9793128-about-chatgpt-pro-tiers',title:/ChatGPT Pro/i},
 {id:'go',url:'https://help.openai.com/en/articles/11989085-what-is-chatgpt-go',title:/ChatGPT Go/i},
 {id:'usage',url:'https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-usage-limits',title:/ChatGPT.*Codex.*usage limits/i}
] as const;
type Source=typeof MEMBERSHIP_SOURCES[number];
type SourceId=Source['id'];
type Topic='price'|'benefit'|'usage';
export type Evidence={text:string;topics:Topic[]};
export type MembershipRecord={id:SourceId;url:string;status:'ok';fingerprint:string;evidence:Evidence[];truncated:boolean}|{id:SourceId;url:string;status:'error';error:string};
export type MembershipSnapshot={schema:1;checkedAt:string;sources:MembershipRecord[]};
export type MembershipChange={id:SourceId;state:'changed'|'unchanged'|'unavailable'|'no-baseline';added?:Evidence[];removed?:Evidence[]};
const MAX_BYTES=8*1024*1024,MAX_EVIDENCE=40,MAX_TEXT=600;
const TOPICS:Record<Topic,RegExp>={
 price:/\$\s?\d|(?:price|pricing|cost|billed|billing|subscription fee|monthly plan|per month)/i,
 benefit:/\b(?:access|benefits?|features?|available|priority|includes?|model availability|expanded|faster)\b/i,
 usage:/\b(?:limits?|allowance|quota|caps?|reset|tokens?|credits?|rollout|rolling|usage|messages?)\b/i
};
function plain(s:string){
 const named:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
 return s.replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(whole,key:string)=>{
  if(key[0]!=='#')return named[key.toLowerCase()]??whole;
  const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):whole;
 }).replace(/\s+/g,' ').trim();
}
const classify=(text:string)=>(Object.keys(TOPICS) as Topic[]).filter(t=>TOPICS[t].test(text));
const fingerprint=(items:Evidence[],truncated:boolean)=>createHash('sha256').update(JSON.stringify({evidence:[...items].sort((a,b)=>a.text<b.text?-1:a.text>b.text?1:0),truncated})).digest('hex');
/** Extract only public article paragraphs/list items, not navigation or scripts.
 * This is an evidence index, not a price table, policy interpretation or account entitlement. */
export function parseMembershipArticle(html:string,source:Source):Extract<MembershipRecord,{status:'ok'}>{
 if(Buffer.byteLength(html)>MAX_BYTES)throw Error('response exceeds size limit');
 const clean=html.replace(/<!--[\s\S]*?-->|<(script|style|template|nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 const heading=[...clean.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)].map(m=>plain(m[1]));
 if(!heading.some(t=>source.title.test(t)))throw Error('unexpected article title');
 const articles=[...clean.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article\s*>/gi)].map(m=>m[1]);
 const mains=[...clean.matchAll(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/gi)].map(m=>m[1]);
 const body=articles.length===1?articles[0]:articles.length===0&&mains.length===1?mains[0]:null;
 if(body===null)throw Error('article body not recognized');
 const seen=new Set<string>(),items:Evidence[]=[];
 let clipped=false;
 for(const m of body.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)){
  const full=plain(m[2]);
  if(full.length<12||/^(?:updated|written by|did this answer|related articles)\b/i.test(full))continue;
  // Exclude API-centric lines; keep consumer usage-policy evidence only.
  if(/\bAPI\b/.test(full))continue;
  const topics=classify(full);if(!topics.length)continue;
  const text=full.slice(0,MAX_TEXT);if(seen.has(text))continue;seen.add(text);
  if(full.length>MAX_TEXT)clipped=true;
  items.push({text,topics:classify(text)});
 }
 const relevant=items.filter(x=>x.topics.length);
 if(relevant.length<2||!relevant.some(e=>e.topics.includes(source.id==='usage'?'usage':source.id==='go'?'benefit':'price')))throw Error('membership evidence structure not recognized');
 const evidence=relevant.slice(0,MAX_EVIDENCE),truncated=clipped||relevant.length>MAX_EVIDENCE;
 return {id:source.id,url:source.url,status:'ok',fingerprint:fingerprint(evidence,truncated),evidence,truncated};
}
async function fetchArticle(source:Source,fetcher:typeof fetch):Promise<MembershipRecord>{
 try{
  const response=await fetcher(source.url,{headers:{Accept:'text/html','User-Agent':'LifeOS-AI-Intelligence'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok){await response.body?.cancel();throw Error('HTTP '+response.status);}
  const len=response.headers.get('content-length');
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_BYTES)){await response.body?.cancel();throw Error('response exceeds size limit');}
  if(!response.body||!response.headers.get('content-type')?.toLowerCase().includes('text/html')){await response.body?.cancel();throw Error('unexpected content');}
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){await reader.cancel();throw Error('response exceeds size limit');}chunks.push(value);}}finally{reader.releaseLock();}
  return parseMembershipArticle(Buffer.concat(chunks,total).toString('utf8'),source);
 }catch(e){
  const message=e instanceof Error?e.message:'request failed';
  return {id:source.id,url:source.url,status:'error',error:/^HTTP \d{3}$/.test(message)||message==='response exceeds size limit'?message:'request or membership article structure validation failed'};
 }
}
export async function collectMembership(fetcher:typeof fetch=fetch,now=()=>new Date()):Promise<MembershipSnapshot>{
 const sources=await Promise.all(MEMBERSHIP_SOURCES.map(s=>fetchArticle(s,fetcher)));
 return {schema:1,checkedAt:now().toISOString(),sources};
}
/** Failed sources never become evidence removals. A truncated index is not a full policy history. */
export function compareMembership(previous:MembershipSnapshot|undefined,current:MembershipSnapshot):MembershipChange[]{
 return current.sources.map(s=>{
  const old=previous?.sources.find(x=>x.id===s.id);
  if(s.status==='error')return {id:s.id,state:'unavailable'};
  if(!old||old.status==='error')return {id:s.id,state:'no-baseline'};
  if(old.fingerprint===s.fingerprint)return {id:s.id,state:'unchanged'};
  const a=new Set(old.evidence.map(e=>e.text)),b=new Set(s.evidence.map(e=>e.text));
  return {id:s.id,state:'changed',added:s.evidence.filter(e=>!a.has(e.text)),removed:old.evidence.filter(e=>!b.has(e.text))};
 });
}
/** Validate an explicitly supplied, local previous snapshot before comparison. */
export function readMembershipSnapshot(raw:unknown):MembershipSnapshot{
 const s=raw as MembershipSnapshot;
 if(!s||s.schema!==1||typeof s.checkedAt!=='string'||!Number.isFinite(Date.parse(s.checkedAt))||!Array.isArray(s.sources)||s.sources.length!==MEMBERSHIP_SOURCES.length)throw Error('invalid membership snapshot');
 for(const source of MEMBERSHIP_SOURCES){
  const matches=s.sources.filter(r=>r?.id===source.id),r=matches[0];
  if(matches.length!==1||r.url!==source.url||!['ok','error'].includes(r.status))throw Error('invalid membership source');
  if(r.status==='error'){if(typeof r.error!=='string'||r.error.length>160)throw Error('invalid source error');continue;}
  if(typeof r.truncated!=='boolean'||!Array.isArray(r.evidence)||r.evidence.length<2||r.evidence.length>MAX_EVIDENCE)throw Error('invalid membership evidence');
  const seen=new Set<string>();
  for(const e of r.evidence){
   if(!e||typeof e.text!=='string'||!e.text.trim()||e.text.length>MAX_TEXT||seen.has(e.text)||!Array.isArray(e.topics)||!e.topics.length||JSON.stringify(e.topics)!==JSON.stringify(classify(e.text)))throw Error('invalid evidence item');
   seen.add(e.text);
  }
  if(r.fingerprint!==fingerprint(r.evidence,r.truncated))throw Error('membership fingerprint mismatch');
 }
 return s;
}
