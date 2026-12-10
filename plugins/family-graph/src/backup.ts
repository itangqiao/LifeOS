import {createHash} from 'node:crypto';
import {decodeFamily,encodeFamily} from './archive.ts';
import type {Family} from './model.ts';
export const BACKUP_LIMIT=256*1024;
const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
export function createBackup(family:Family,createdAt=new Date().toISOString()):Buffer {
  if(!validDate(createdAt)) throw Error('invalid backup date');
  const archive=encodeFamily(family);
  const bytes=Buffer.from(JSON.stringify({format:'lifeos.family.backup',version:1,createdAt,sha256:digest(archive),archive:archive.toString('base64')},null,2)+'\n');
  if(bytes.length>BACKUP_LIMIT) throw Error('backup too large');
  return bytes;
}
function validDate(value:unknown):value is string {
  return typeof value==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
}
export function restoreBackup(bytes:Buffer):{family:Family;createdAt:string;sha256:string} {
  if(bytes.length>BACKUP_LIMIT) throw Error('backup too large');
  const b=JSON.parse(bytes.toString('utf8'));
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='archive,createdAt,format,sha256,version'||b.format!=='lifeos.family.backup'||b.version!==1||!validDate(b.createdAt)||typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256)||typeof b.archive!=='string') throw Error('invalid backup');
  const archive=Buffer.from(b.archive,'base64');
  if(archive.toString('base64')!==b.archive||digest(archive)!==b.sha256) throw Error('backup integrity mismatch');
  const family=decodeFamily(archive);
  if(!encodeFamily(family).equals(archive)) throw Error('noncanonical backup archive');
  return {family,createdAt:b.createdAt,sha256:b.sha256};
}
