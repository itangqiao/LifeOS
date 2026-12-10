import { collectReleases,type ReadResult,type ReleaseReport } from './releases.ts';
export const CHATGPT_NOTES_URL='https://help.openai.com/en/articles/6825453-chatgpt-release-notes';
export type ChatGPTNote={date:string;title:string};
export type ChatGPTNotes={latestDate:string;notes:ChatGPTNote[];windowDays:14;truncated:boolean};
const LIMIT=8*1024*1024,MAX_NOTES=40;
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
function plain(s:string){
 const entities:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
 return s.replace(/<[^>]*>/g,' ').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(whole,key:string)=>{
  if(key[0]!=='#')return entities[key.toLowerCase()]??whole;
  const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):whole;
 }).replace(/\s+/g,' ').trim();
}
function parseDay(s:string):string|null{
 const m=/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
 if(!m)return null;
 const month=months.findIndex(v=>v.toLowerCase()===m[1].toLowerCase()),day=Number(m[2]),year=Number(m[3]);
 if(month<0||year<2022||year>2100||day<1||day>31)return null;
 const d=new Date(Date.UTC(year,month,day));
 if(d.getUTCMonth()!==month||d.getUTCDate()!==day)return null;
 return d.toISOString().slice(0,10);
}
/** Deliberately narrow heading-only adapter for dated English release notes.
 * Date headings are calendar labels, not timestamps. Layout drift fails closed. */
export function parseChatGPTNotes(html:string,now:Date):ChatGPTNotes{
 if(Buffer.byteLength(html)>LIMIT)throw Error('response exceeds size limit');
 const today=new Date(now.getTime()+8*3600000).toISOString().slice(0,10);
 const cutoff=new Date(Date.parse(today+'T00:00:00Z')-13*86400000).toISOString().slice(0,10);
 const cleaned=html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 const groups:{date:string;level:number;titles:string[]}[]=[];
 let current:typeof groups[number]|undefined;
 for(const h of cleaned.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)){
  const heading=plain(h[2]),level=Number(h[1]),date=parseDay(heading);
  if(date){current={date,level,titles:[]};groups.push(current);continue;}
  if(!current||!heading)continue;
  if(level<=current.level){current=undefined;continue;}
  // Only immediate subheadings, not nested sections such as "Availability".
  if(level===current.level+1)current.titles.push(heading.slice(0,300));
 }
 const dated=groups.filter(g=>g.date<=today).sort((a,b)=>b.date.localeCompare(a.date));
 if(!dated.length)throw Error('dated release-note headings not found');
 const seen=new Set<string>(),notes:ChatGPTNote[]=[];
 for(const g of dated.filter(g=>g.date>=cutoff)){
  for(const title of g.titles.length?g.titles:['查看该日期的官方更新记录']){
   const k=g.date+'\0'+title;if(seen.has(k))continue;seen.add(k);notes.push({date:g.date,title});
  }
 }
 return {latestDate:dated[0].date,notes:notes.slice(0,MAX_NOTES),windowDays:14,truncated:notes.length>MAX_NOTES};
}
export async function collectChatGPTNotes(fetcher:typeof fetch=fetch,now=()=>new Date()):Promise<ReadResult<ChatGPTNotes>>{
 try{
  const response=await fetcher(CHATGPT_NOTES_URL,{headers:{Accept:'text/html','User-Agent':'LifeOS-AI-Intelligence'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(!response.ok){await response.body?.cancel();throw Error('HTTP '+response.status);}
  const len=response.headers.get('content-length');
  if(len!==null&&(!/^\d+$/.test(len)||Number(len)>LIMIT)){await response.body?.cancel();throw Error('response exceeds size limit');}
  if(!response.headers.get('content-type')?.toLowerCase().includes('text/html')||!response.body){await response.body?.cancel();throw Error('unexpected content');}
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>LIMIT){await reader.cancel();throw Error('response exceeds size limit');}chunks.push(value);}
  }finally{reader.releaseLock();}
  return {ok:true,value:parseChatGPTNotes(Buffer.concat(chunks,bytes).toString('utf8'),now())};
 }catch(e){
  const message=e instanceof Error?e.message:'request failed';
  return {ok:false,error:/^HTTP \d{3}$/.test(message)||message==='response exceeds size limit'||message==='dated release-note headings not found'?message:'request or release-note structure validation failed'};
 }
}
export async function collectIntelligence(fetcher:typeof fetch=fetch,now=()=>new Date()):Promise<ReleaseReport>{
 const [report,chatgpt]=await Promise.all([collectReleases(fetcher,now),collectChatGPTNotes(fetcher,now)]);
 return {...report,checkedAt:now().toISOString(),chatgpt};
}
