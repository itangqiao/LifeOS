import type { ReadResult } from './releases.ts';
export const MODEL_NOTES_URL='https://help.openai.com/en/articles/9624314-model-release-notes';
const LIMIT=8*1024*1024,MAX_ITEMS=60;
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
type Surface='chat'|'work'|'codex';
export type ModelNote={date:string;title:string;kind:'retirement'|'release'|'update';mentionedSurfaces:Surface[]};
export type ModelNotes={source:string;checkedAt:string;latestRelevantDate:string|null;windowDays:90;items:ModelNote[];truncated:boolean};
function plain(s:string){
 const named:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
 return s.replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(whole,key:string)=>{
  if(key[0]!=='#')return named[key.toLowerCase()]??whole;
  const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):whole;
 }).replace(/\s+/g,' ').trim();
}
function calendarDay(text:string){
 const m=/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(text);
 if(!m)return null;
 const month=MONTHS.findIndex(x=>x.toLowerCase()===m[1].toLowerCase()),day=Number(m[2]),year=Number(m[3]);
 if(month<0||year<2022||year>2100||day<1||day>31)return null;
 const d=new Date(Date.UTC(year,month,day));return d.getUTCMonth()===month&&d.getUTCDate()===day?d.toISOString().slice(0,10):null;
}
function classify(title:string,body:string):Omit<ModelNote,'date'|'title'>|null{
 const heading=title.normalize('NFKC');
 // A product mention in an API-specific announcement is not sufficient to include that announcement.
 if(/\b(?:API|Model Spec|open[- ]weight)\b/i.test(heading))return null;
 if(!/\b(?:GPT[\s\-\u2010-\u2015]?[0-9]|o[134](?:[- ]mini)?|models?|Codex|Astra|Sol|Terra|Luna)\b/i.test(heading))return null;
 const text=heading+' '+body;
 const mentionedSurfaces:Surface[]=[];
 if(/\bChatGPT\b|\bChat tab\b|\bmodel picker\b/i.test(text))mentionedSurfaces.push('chat');
 if(/\bChatGPT Work\b|\bin Work\b|\bWork and Codex\b|\bWork, Codex\b/i.test(text))mentionedSurfaces.push('work');
 if(/\bCodex\b/i.test(text))mentionedSurfaces.push('codex');
 if(!mentionedSurfaces.length)return null;
 // API-only bodies with incidental product references are intentionally excluded.
 if(/\b(?:available|access|use)\b.{0,40}\b(?:only|exclusively)\b.{0,40}\bAPI\b/i.test(body))return null;
 const kind=/\b(?:retir\w*|sunset|deprecat\w*)\b/i.test(heading)?'retirement':/\b(?:introduc\w*|launch\w*|releas\w*)\b/i.test(heading)?'release':'update';
 return {kind,mentionedSurfaces};
}
/** Narrow dated-heading index. Labels record mentions, not entitlements or rollout completion. */
export function parseModelNotes(html:string,now:Date):ModelNotes{
 if(Buffer.byteLength(html)>LIMIT)throw Error('response exceeds size limit');
 const checkedAt=now.toISOString(),today=new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
 const cutoff=new Date(Date.parse(today+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
 const clean=html.replace(/<!--[\s\S]*?-->|<(script|style|template|nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 if(!/<h1\b[^>]*>[\s\S]*?<\/h1\s*>/i.test(clean)||![...clean.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)].some(m=>/^Model Release Notes$/i.test(plain(m[1]))))throw Error('unexpected model release notes title');
 const headings=[...clean.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)];
 let current:{date:string;level:number}|undefined,dated=0,sections=0;
 const items:ModelNote[]=[],seen=new Set<string>();
 for(let i=0;i<headings.length;i++){
  const h=headings[i],title=plain(h[2]),level=Number(h[1]),date=calendarDay(title);
  if(date){current={date,level};if(date<=today)dated++;continue;}
  if(!current||!title)continue;
  if(level<=current.level){current=undefined;continue;}
  if(level!==current.level+1)continue;
  if(current.date>today)continue;
  sections++;
  let next=i+1;while(next<headings.length&&Number(headings[next][1])>level)next++;
  const body=plain(clean.slice(h.index!+h[0].length,headings[next]?.index??clean.length)).slice(0,16000);
  const info=classify(title,body);
  if(!info)continue;
  const safeTitle=title.slice(0,300),key=current.date+'\0'+safeTitle;
  if(seen.has(key))continue;seen.add(key);
  items.push({date:current.date,title:safeTitle,...info});
 }
 if(!dated||!sections)throw Error('dated model note sections not recognized');
 items.sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title));
 const recent=items.filter(n=>n.date>=cutoff);
 return {source:MODEL_NOTES_URL,checkedAt,latestRelevantDate:items[0]?.date??null,windowDays:90,items:recent.slice(0,MAX_ITEMS),truncated:recent.length>MAX_ITEMS};
}
export async function collectModelNotes(fetcher:typeof fetch=fetch,now=()=>new Date()):Promise<ReadResult<ModelNotes>>{
 try{
  const response=await fetcher(MODEL_NOTES_URL,{headers:{Accept:'text/html','User-Agent':'LifeOS-AI-Intelligence'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok){await response.body?.cancel();throw Error('HTTP '+response.status);}
  const len=response.headers.get('content-length');
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>LIMIT)){await response.body?.cancel();throw Error('response exceeds size limit');}
  if(!response.body||!response.headers.get('content-type')?.toLowerCase().includes('text/html')){await response.body?.cancel();throw Error('unexpected content');}
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>LIMIT){await reader.cancel();throw Error('response exceeds size limit');}chunks.push(value);}}finally{reader.releaseLock();}
  return {ok:true,value:parseModelNotes(Buffer.concat(chunks,bytes).toString('utf8'),now())};
 }catch(e){
  const message=e instanceof Error?e.message:'request failed';
  return {ok:false,error:/^HTTP \d{3}$/.test(message)||message==='response exceeds size limit'?message:'request or model release note structure validation failed'};
 }
}
