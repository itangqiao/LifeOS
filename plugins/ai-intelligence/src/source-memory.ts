import { validateModelNotes } from './model-memory.ts';
import type { ModelNotes } from './model-notes.ts';
import { SOURCES,parseRelease,type Release,type ReleaseReport,type Source } from './releases.ts';
import type { ChatGPTNotes } from './chatgpt-notes.ts';
type Success<T>={checkedAt:string;value:T};
type ReleaseMemory={id:Source['id'];latest?:Success<Release>;recent?:Success<Release[]>};
export type SourceMemory={schema:1;releases:ReleaseMemory[];chatgpt?:Success<ChatGPTNotes>;models?:Success<ModelNotes>};
const MARKER='lifeos-intelligence-source-memory-v1:';
const MAX=320*1024;
const date=(s:unknown):s is string=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const day=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&date(s+'T00:00:00.000Z');
function object(x:unknown):Record<string,unknown>{
 if(!x||typeof x!=='object'||Array.isArray(x))throw Error('invalid source memory');
 return x as Record<string,unknown>;
}
function release(v:unknown,source:Source):Release{
 const x=object(v);
 const parsed=parseRelease({tag_name:x.tag,name:x.title,published_at:x.publishedAt,prerelease:x.prerelease,draft:false,html_url:x.url,body:x.excerpt},source);
 if(!parsed||JSON.stringify(parsed)!==JSON.stringify(v))throw Error('invalid remembered release');
 return parsed;
}
function notes(v:unknown,checkedAt:string):ChatGPTNotes{
 const x=object(v);
 const today=new Date(Date.parse(checkedAt)+8*3600000).toISOString().slice(0,10),cutoff=new Date(Date.parse(today+'T00:00:00Z')-13*86400000).toISOString().slice(0,10);
 if(!day(x.latestDate)||x.latestDate>today||x.windowDays!==14||typeof x.truncated!=='boolean'||!Array.isArray(x.notes)||x.notes.length>40)throw Error('invalid remembered ChatGPT notes');
 const latestDate=x.latestDate;
 const seen=new Set<string>();
 const items=x.notes.map(n=>{
  const item=object(n);
  if(!day(item.date)||item.date<cutoff||item.date>latestDate||typeof item.title!=='string'||!item.title.trim()||item.title.length>300)throw Error('invalid remembered note');
  const key=item.date+'\0'+item.title;if(seen.has(key))throw Error('duplicate remembered note');seen.add(key);
  return {date:item.date,title:item.title};
 });
 return {latestDate:x.latestDate,notes:items,windowDays:14,truncated:x.truncated};
}
function success<T>(raw:unknown,parse:(v:unknown,at:string)=>T):Success<T>|undefined{
 if(raw===undefined)return undefined;
 const x=object(raw);if(!date(x.checkedAt))throw Error('invalid remembered observation time');
 return {checkedAt:x.checkedAt,value:parse(x.value,x.checkedAt)};
}
export function validateSourceMemory(raw:unknown):SourceMemory{
 const x=object(raw);if(x.schema!==1||!Array.isArray(x.releases)||x.releases.length!==SOURCES.length)throw Error('invalid source memory inventory');
 const releases=SOURCES.map(source=>{
  const matches=(x.releases as unknown[]).map(object).filter(r=>r.id===source.id);
  if(matches.length!==1)throw Error('invalid source memory identity');
  const r=matches[0];
  const latest=success(r.latest,v=>{const p=release(v,source);if(p.prerelease)throw Error('invalid remembered stable release');return p;});
  const recent=success(r.recent,v=>{
   if(!Array.isArray(v)||v.length>10)throw Error('invalid remembered recent releases');
   const items=v.map(i=>release(i,source));if(new Set(items.map(i=>i.tag)).size!==items.length)throw Error('duplicate remembered release');return items;
  });
  return {id:source.id,...(latest?{latest}:{}),...(recent?{recent}:{})};
 });
 const chatgpt=success(x.chatgpt,notes);
 const models=success(x.models,(v,at)=>{const model=validateModelNotes(v);if(model.checkedAt!==at)throw Error('model observation time mismatch');return model;});
 return {schema:1,releases,...(chatgpt?{chatgpt}:{}),...(models?{models}:{})};
}
export function rememberSources(report:ReleaseReport,previous?:SourceMemory):SourceMemory{
 if(!date(report.checkedAt)||report.sources.length!==SOURCES.length)throw Error('invalid collection inventory');
 const old=previous?validateSourceMemory(previous):undefined;
 const releases=SOURCES.map(source=>{
  const rows=report.sources.filter(s=>s.source.id===source.id);
  if(rows.length!==1||rows[0].source.repo!==source.repo||rows[0].source.name!==source.name)throw Error('invalid collection source identity');
  const r=rows[0],before=old?.releases.find(s=>s.id===source.id);
  if([before?.latest,before?.recent].some(s=>s&&s.checkedAt>report.checkedAt))throw Error('collection predates remembered evidence');
  const latest=r.latest.ok?{checkedAt:report.checkedAt,value:r.latest.value}:before?.latest;
  const recent=r.recent.ok?{checkedAt:report.checkedAt,value:r.recent.value}:before?.recent;
  return {id:source.id,...(latest?{latest}:{}),...(recent?{recent}:{})};
 });
 if(old?.chatgpt&&old.chatgpt.checkedAt>report.checkedAt)throw Error('collection predates remembered evidence');
 const chatgpt=report.chatgpt?.ok?{checkedAt:report.checkedAt,value:report.chatgpt.value}:old?.chatgpt;
 if(old?.models&&old.models.checkedAt>report.checkedAt)throw Error('collection predates remembered model evidence');
 const models=report.models?.ok?{checkedAt:report.models.value.checkedAt,value:report.models.value}:old?.models;
 if(models&&models.checkedAt>report.checkedAt)throw Error('model observation follows collection');
 if(report.models?.ok&&old?.models&&models!.checkedAt<old.models.checkedAt)throw Error('collection predates remembered model evidence');
 return validateSourceMemory({schema:1,releases,...(chatgpt?{chatgpt}:{}),...(models?{models}:{})});
}
export function sourceMemoryComment(memory:SourceMemory){
 const encoded=Buffer.from(JSON.stringify(validateSourceMemory(memory)),'utf8').toString('base64');
 if(encoded.length>MAX)throw Error('source memory exceeds size limit');
 return '<!--'+MARKER+encoded+'-->';
}
/** Only read a single bounded marker from our existing installed HTML. No evaluation. */
export function readSourceMemory(html:string):SourceMemory|undefined{
 const start=html.indexOf('<!--'+MARKER);
 if(start<0)return undefined;
 const offset=start+4+MARKER.length,end=html.indexOf('-->',offset);
 if(end<0||end-offset>MAX||html.indexOf('<!--'+MARKER,offset)>=0)throw Error('invalid source memory marker');
 const encoded=html.slice(offset,end);
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error('invalid source memory encoding');
 const data=Buffer.from(encoded,'base64');if(data.toString('base64')!==encoded)throw Error('invalid source memory encoding');
 return validateSourceMemory(JSON.parse(data.toString('utf8')));
}
export function requireFallbacks(report:ReleaseReport,memory:SourceMemory){
 for(const r of report.sources){
  const old=memory.releases.find(s=>s.id===r.source.id);
  if((!r.latest.ok&&!old?.latest)||(!r.recent.ok&&!old?.recent))throw Error('missing successful source baseline: '+r.source.id);
 }
 if(report.chatgpt&&!report.chatgpt.ok&&!memory.chatgpt)throw Error('missing successful source baseline: chatgpt');
 if(!report.models?.ok&&!report.chatgpt?.ok&&!report.sources.some(s=>s.latest.ok||s.recent.ok))throw Error('all product sources failed; existing snapshot retained');
}
