import { MODEL_NOTES_URL,type ModelNotes,type ModelNote } from './model-notes.ts';
const iso=(s:unknown):s is string=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const day=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&iso(s+'T00:00:00.000Z');
export function validateModelNotes(raw:unknown):ModelNotes{
 const x=raw as ModelNotes;
 if(!x||x.source!==MODEL_NOTES_URL||!iso(x.checkedAt)||x.windowDays!==90||typeof x.truncated!=='boolean'||!Array.isArray(x.items)||x.items.length>60)throw Error('invalid remembered model notes');
 const today=new Date(Date.parse(x.checkedAt)+8*3600000).toISOString().slice(0,10),cutoff=new Date(Date.parse(today+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
 if(x.latestRelevantDate!==null&&(!day(x.latestRelevantDate)||x.latestRelevantDate>today))throw Error('invalid latest model announcement date');
 const seen=new Set<string>(),items:ModelNote[]=[];
 for(const n of x.items){
  if(!n||!day(n.date)||n.date<cutoff||n.date>today||!x.latestRelevantDate||n.date>x.latestRelevantDate||typeof n.title!=='string'||!n.title.trim()||n.title.length>300||!['retirement','release','update'].includes(n.kind)||!Array.isArray(n.mentionedSurfaces)||!n.mentionedSurfaces.length||n.mentionedSurfaces.some(s=>!['chat','work','codex'].includes(s))||new Set(n.mentionedSurfaces).size!==n.mentionedSurfaces.length)throw Error('invalid remembered model announcement');
  const key=n.date+'\0'+n.title;if(seen.has(key))throw Error('duplicate remembered model announcement');seen.add(key);
  items.push({date:n.date,title:n.title,kind:n.kind,mentionedSurfaces:[...n.mentionedSurfaces]});
 }
 if(items.length&&items[0].date!==x.latestRelevantDate)throw Error('invalid model announcement order');
 if(items.some((n,i)=>i>0&&n.date>items[i-1].date))throw Error('invalid model announcement order');
 return {source:MODEL_NOTES_URL,checkedAt:x.checkedAt,latestRelevantDate:x.latestRelevantDate,windowDays:90,items,truncated:x.truncated};
}
