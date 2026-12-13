import {lstat,readFile,rename,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseVideoSource,verifyImportedNote} from './source.ts';
import {formatTranscriptSegments,validateTranscriptSegments,type TranscriptSegment} from './subtitle-import.ts';
export class InvalidImport extends Error {}
export class Conflict extends Error {}
export class ArchiveCapacityExceeded extends InvalidImport {}
export type ReadingNote = {
  sourceKind: 'biji' | 'subtitle-file' | 'whisper'; key: string; sourceUrl: string; title: string; original: string;
  summary?: string; providerNoteId?: string; segments?: TranscriptSegment[]; fileName?: string; transcription?: {engine:'whisper.cpp';engineVersion:string;model:string}; savedAt: string;
};
export function validateReadingNote(raw:unknown):Omit<ReadingNote,'savedAt'>{
  try {
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error();
    const v=raw as Record<string,unknown>, source=parseVideoSource(typeof v.sourceUrl==='string'?v.sourceUrl:'');
    if(typeof v.title!=='string'||!v.title.trim()||v.title.length>240)throw Error();
    if(v.sourceKind==='subtitle-file'||v.sourceKind==='whisper'){
      const segments=validateTranscriptSegments(v.segments),original=formatTranscriptSegments(segments);
      if(typeof v.fileName!=='string'||!v.fileName.trim()||v.fileName.length>180||/[\\/\u0000-\u001f]/.test(v.fileName))throw Error();
      if(v.sourceKind==='whisper'){
        const meta=v.transcription as Record<string,unknown>|undefined;
        if(!meta||Object.keys(meta).length!==3||meta.engine!=='whisper.cpp'||typeof meta.engineVersion!=='string'||
           !/^\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.-]+)?$/.test(meta.engineVersion)||
           typeof meta.model!=='string'||!meta.model.trim()||meta.model.length>180||meta.model==='.'||meta.model==='..'||/[\\/\u0000-\u001f\u007f]/.test(meta.model))throw Error();
        return {sourceKind:'whisper',key:source.key,sourceUrl:source.url,title:v.title.trim(),original,segments,fileName:v.fileName,
          transcription:{engine:'whisper.cpp',engineVersion:meta.engineVersion,model:meta.model}};
      }
      return {sourceKind:'subtitle-file',key:source.key,sourceUrl:source.url,title:v.title.trim(),original,segments,fileName:v.fileName};
    }
    if(v.sourceKind!==undefined&&v.sourceKind!=='biji')throw Error();
    const url=new URL(typeof v.noteUrl==='string'?v.noteUrl:''),id=/^\/mine\/notes\/([a-zA-Z0-9_-]{1,256})\/?$/.exec(url.pathname)?.[1];
    if(!id||url.origin!=='https://www.biji.com'||url.username||url.password||typeof v.original!=='string'||typeof v.summary!=='string'||v.original.trim()===v.summary.trim())throw Error();
    const note=verifyImportedNote(source,{sourceUrl:typeof v.observedUrl==='string'?v.observedUrl:'',providerNoteId:id,original:v.original,summary:v.summary});
    return {...note,sourceKind:'biji',key:source.key,title:v.title.trim()};
  } catch {throw new InvalidImport();}
}
const limit=24*1024*1024;
async function read(file:string):Promise<{rows:ReadingNote[];source:Buffer}>{
  let stat;
  try{stat=await lstat(file);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return {rows:[],source:Buffer.from('[]')};throw e;}
  if(!stat.isFile()||stat.nlink!==1||stat.size>limit||(stat.mode&0o077))throw Error('unsafe archive');
  const source=await readFile(file);
  const rows=JSON.parse(source.toString('utf8'));
  if(!Array.isArray(rows))throw Error('invalid archive');
  const validated=rows.map(row=>{
    const note=row?.sourceKind==='subtitle-file'||row?.sourceKind==='whisper'?validateReadingNote(row):validateReadingNote({...row,sourceKind:'biji',observedUrl:row.sourceUrl,noteUrl:'https://www.biji.com/mine/notes/'+row.providerNoteId});
    if(note.key!==row.key||note.sourceUrl!==row.sourceUrl||new Date(row.savedAt).toISOString()!==row.savedAt)throw Error('invalid record');
    if(note.sourceKind==='biji'&&note.providerNoteId!==row.providerNoteId)throw Error('invalid provider record');
    return {...note,savedAt:row.savedAt};
  });
  return {rows:validated,source};
}
// Only called under the supervisor's exclusive installation lock.
export async function archive(dir:string,revision:string,input?:unknown){
  const file=join(dir,'notes-v1.json'),{rows,source}=await read(file);
  if(input===undefined)return {revision,rows};
  const body=input as {revision?:string;confirmed?:boolean};
  if(body?.revision!==revision||body.confirmed!==true)throw new Conflict();
  const note=validateReadingNote(input);
  // Legacy provider records remain readable; all new imports are local sources.
  if(note.sourceKind==='biji')throw new InvalidImport();
  if(rows.some(r=>r.key===note.key))throw new Conflict();
  rows.unshift({...note,savedAt:new Date().toISOString()});
  // Validated rows are a display projection. Never serialize that projection
  // over historical data (e.g. an older original that differs from its cues).
  const start=source.indexOf('[')+1;
  const entry=Buffer.from(JSON.stringify(rows[0])+(rows.length>1?',':''));
  if(source.length+entry.length>limit)throw new ArchiveCapacityExceeded();
  const bytes=Buffer.concat([source.subarray(0,start),entry,source.subarray(start)]);
  const temp=join(dir,randomUUID()+'.tmp');
  try{await writeFile(temp,bytes,{mode:0o600,flag:'wx',flush:true});await rename(temp,file);}
  finally{await rm(temp,{force:true});}
  return {revision,rows};
}
