import {lstat,readFile,rename,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {parseVideoSource,verifyImportedNote} from './source.ts';

export class InvalidImport extends Error {}
export class Conflict extends Error {}

function validate(raw:unknown){
  try {
    if(!raw||typeof raw!=='object')throw Error();
    const v=raw as Record<string,string>;
    const url=new URL(v.noteUrl);
    const id=/^\/mine\/notes\/([a-zA-Z0-9_-]{1,256})\/?$/.exec(url.pathname)?.[1];
    if(!id||url.origin!=='https://www.biji.com'||url.username||url.password||
       typeof v.title!=='string'||!v.title.trim()||v.title.length>240||
       typeof v.original!=='string'||typeof v.summary!=='string'||v.original.trim()===v.summary.trim())throw Error();
    const source=parseVideoSource(v.sourceUrl);
    const note=verifyImportedNote(source,{sourceUrl:v.observedUrl,providerNoteId:id,original:v.original,summary:v.summary});
    return {...note,key:source.key,title:v.title.trim()};
  } catch {throw new InvalidImport();}
}
export type ReadingNote=ReturnType<typeof validate>&{savedAt:string};
const limit=24*1024*1024;
async function read(file:string):Promise<ReadingNote[]>{
  let stat;
  try{stat=await lstat(file);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return [];throw e;}
  if(!stat.isFile()||stat.nlink!==1||stat.size>limit||(stat.mode&0o077))throw Error('unsafe archive');
  const rows=JSON.parse(await readFile(file,'utf8'));
  if(!Array.isArray(rows))throw Error('invalid archive');
  return rows.map(row=>{
    const note=validate({...row,observedUrl:row.sourceUrl,noteUrl:'https://www.biji.com/mine/notes/'+row.providerNoteId});
    if(note.key!==row.key||note.providerNoteId!==row.providerNoteId||new Date(row.savedAt).toISOString()!==row.savedAt)
      throw Error('invalid record');
    return {...note,savedAt:row.savedAt};
  });
}

// Only called under the supervisor's exclusive installation lock.
export async function archive(dir:string,revision:string,input?:unknown){
  const file=join(dir,'notes-v1.json');
  const rows=await read(file);
  if(input===undefined)return {revision,rows};
  const body=input as {revision?:string;confirmed?:boolean};
  if(body?.revision!==revision||body.confirmed!==true)throw new Conflict();
  const note=validate(input);
  if(rows.some(r=>r.key===note.key||r.providerNoteId===note.providerNoteId))throw new Conflict();
  rows.unshift({...note,savedAt:new Date().toISOString()});
  const bytes=Buffer.from(JSON.stringify(rows));
  if(bytes.length>limit)throw new InvalidImport();
  const temp=join(dir,randomUUID()+'.tmp');
  try{
    await writeFile(temp,bytes,{mode:0o600,flag:'wx',flush:true});
    await rename(temp,file);
  }finally{await rm(temp,{force:true});}
  return {revision,rows};
}
