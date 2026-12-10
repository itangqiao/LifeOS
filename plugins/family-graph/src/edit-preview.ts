import {createHash} from 'node:crypto';
import {applyEdits,encodeFamily,decodeFamily} from './archive.ts';
import type {Family} from './model.ts';
export function archiveRevision(family:Family):string {
  return createHash('sha256').update(encodeFamily(family)).digest('hex');
}
export type EditPreview={beforeRevision:string;afterRevision:string;changed:boolean;counts:{peopleBefore:number;peopleAfter:number;linksBefore:number;linksAfter:number;titlesBefore:number;titlesAfter:number};next:Family};
/** Trusted in-memory planning only. The future host must recheck the revision
 * under its authorized write transaction; this function is not a write API. */
export function previewEdits(family:Family,expectedRevision:string,patch:unknown):EditPreview {
  const before=decodeFamily(encodeFamily(family));
  const beforeRevision=archiveRevision(before);
  if(beforeRevision!==expectedRevision)throw Error('stale family revision');
  const next=applyEdits(before,patch);
  const afterRevision=archiveRevision(next);
  return {beforeRevision,afterRevision,changed:beforeRevision!==afterRevision,counts:{peopleBefore:before.people.length,peopleAfter:next.people.length,linksBefore:before.links.length,linksAfter:next.links.length,titlesBefore:before.titles?.length??0,titlesAfter:next.titles?.length??0},next};
}
