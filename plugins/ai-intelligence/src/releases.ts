import type { ModelNotes } from './model-notes.ts';
import type { ChatGPTNotes } from './chatgpt-notes.ts';
export const SOURCES=[
 {id:'codex',name:'OpenAI Codex',repo:'openai/codex'},
 {id:'gemini-cli',name:'Google Gemini CLI',repo:'google-gemini/gemini-cli'}
] as const;
export type Source=typeof SOURCES[number];
export type Release={tag:string;title:string;publishedAt:string;prerelease:boolean;url:string;excerpt:string};
export type ReadResult<T>={ok:true;value:T}|{ok:false;error:string};
export type SourceReport={source:Source;latest:ReadResult<Release>;recent:ReadResult<Release[]>};
export type ReleaseReport={checkedAt:string;sources:SourceReport[];chatgpt?:ReadResult<ChatGPTNotes>;models?:ReadResult<ModelNotes>};
const LIMIT=4*1024*1024,RECENT_LIMIT=10;
function text(v:unknown,max:number){if(typeof v!=='string'||!v.trim())throw Error('invalid release text');return v.trim().slice(0,max).trimEnd();}
export function parseRelease(raw:unknown,source:Source):Release|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid release metadata');
 const r=raw as Record<string,unknown>;
 if(typeof r.draft!=='boolean'||typeof r.prerelease!=='boolean')throw Error('invalid release flags');
 if(r.draft)return null;
 const tag=text(r.tag_name,256),title=typeof r.name==='string'&&r.name.trim()?text(r.name,200):tag.slice(0,200).trimEnd();
 if(typeof r.published_at!=='string'||!Number.isFinite(Date.parse(r.published_at)))throw Error('invalid publication date');
 if(typeof r.html_url!=='string'||r.html_url.length>2048)throw Error('invalid release URL');
 const url=new URL(r.html_url);
 if(url.origin!=='https://github.com'||url.username||url.password||url.search||url.hash||
    !url.pathname.startsWith('/'+source.repo+'/releases/tag/')||url.pathname.length<=('/'+source.repo+'/releases/tag/').length)throw Error('unexpected release URL');
 const excerpt=typeof r.body==='string'?r.body.trim().slice(0,700).trimEnd():'';
 return {tag,title,publishedAt:new Date(r.published_at).toISOString(),prerelease:r.prerelease,url:url.href,excerpt};
}
async function readJson(url:string,fetcher:typeof fetch){
 const response=await fetcher(url,{headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'LifeOS-AI-Intelligence'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!response.ok){await response.body?.cancel();throw Error('HTTP '+response.status);}
 const len=response.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>LIMIT)){await response.body?.cancel();throw Error('response exceeds size limit');}
 if(!response.body)throw Error('empty response');
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>LIMIT){await reader.cancel();throw Error('response exceeds size limit');}chunks.push(value);}
 }finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks,bytes).toString('utf8')) as unknown;
}
async function capture<T>(fn:()=>Promise<T>):Promise<ReadResult<T>>{
 try{return {ok:true,value:await fn()};}
 catch(e){
  const message=e instanceof Error?e.message:'request failed';
  // Never include a response body, request secrets, or arbitrary upstream text in diagnostics.
  return {ok:false,error:/^HTTP \d{3}$/.test(message)?message:message==='response exceeds size limit'?message:'request or release metadata validation failed'};
 }
}
export async function collectReleases(fetcher:typeof fetch=fetch,now=()=>new Date()):Promise<ReleaseReport>{
 const sources=await Promise.all(SOURCES.map(async source=>{
  const base='https://api.github.com/repos/'+source.repo+'/releases';
  const [latest,recent]=await Promise.all([
   capture(async()=>{const release=parseRelease(await readJson(base+'/latest',fetcher),source);if(!release||release.prerelease)throw Error('not a stable release');return release;}),
   capture(async()=>{
    const raw=await readJson(base+'?per_page='+RECENT_LIMIT,fetcher);
    if(!Array.isArray(raw)||raw.length>RECENT_LIMIT)throw Error('invalid release list');
    const seen=new Set<string>(),releases:Release[]=[];
    for(const value of raw){const r=parseRelease(value,source);if(!r||seen.has(r.tag))continue;seen.add(r.tag);releases.push(r);}
    return releases.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.tag.localeCompare(b.tag));
   })
  ]);
  return {source,latest,recent};
 }));
 return {checkedAt:now().toISOString(),sources};
}
