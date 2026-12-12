import {parseFamily,queryPair,memoizeCalculator,type Family,type Calculator} from './model.ts';
import {projectGraph,type GraphOptions} from './projection.ts';
import {projectPedigree} from './pedigree.ts';
import {dialectCandidates,compareRelationDialect,type Region} from './dialect.ts';
import {siblingEvidence} from './siblings.ts';
import {inspectQuality} from './quality.ts';
import {archiveRevision,previewEdits} from './edit-preview.ts';
import {encodeFamily} from './archive.ts';
const HISTORY_LIMIT=20;
/** Fictional in-memory workbench; a monotonic session version prevents ABA
 * after undo/redo. Production requires host-authorized durable transactions. */
export function createWorkbench(input:Family,calculate:Calculator){
 let family=parseFamily(input),sequence=0;
 const undo:Family[]=[],redo:Family[]=[];
 const cached=memoizeCalculator(calculate);
 const revision=()=>sequence+':'+archiveRevision(family);
 const history=()=>({undo:undo.length,redo:redo.length});
 const assertRevision=(expected:string)=>{if(expected!==revision())throw Error('stale family revision');};
 const boundedPush=(stack:Family[],value:Family)=>{stack.push(value);if(stack.length>HISTORY_LIMIT)stack.shift();};
 function preview(expected:string,patch:unknown){
  assertRevision(expected);
  const p=previewEdits(family,archiveRevision(family),patch);
  return {...p,quality:inspectQuality(p.next).counts,beforeRevision:expected,afterRevision:p.changed?(sequence+1)+':'+p.afterRevision:expected};
 }
 function move(expected:string,direction:'undo'|'redo'){
  assertRevision(expected);
  const source=direction==='undo'?undo:redo,target=direction==='undo'?redo:undo;
  if(!source.length)throw Error('no history entry');
  boundedPush(target,family);family=source.pop()!;sequence++;
  return {revision:revision(),history:history()};
 }
 return {
  view(options:GraphOptions={}){return {revision:revision(),graph:projectGraph(family,options),history:history()};},
  pedigree(focus:string,left:Region,right:Region,scope:'modern'|'historical'|'all'){return {revision:revision(),rows:projectPedigree(family,focus,cached,left,right,scope)};},
  quality(){return inspectQuality(family);},
  members(){return family.people.map(({localTitle,...p})=>({...p}));},
  records(){return {focus:family.focus,links:family.links.map(l=>({...l})),titles:(family.titles??[]).map(t=>({...t}))};},
  pair(from:string,to:string,regions?:{left:Region;right:Region;scope:'modern'|'historical'|'all'}){
   const pair=queryPair(family,from,to,cached);
   const comparison=regions===undefined?undefined:{forward:compareRelationDialect(pair.forward,regions.left,regions.right,regions.scope),reverse:compareRelationDialect(pair.reverse,regions.left,regions.right,regions.scope)};
   return {...pair,comparison,forwardDialect:dialectCandidates(pair.forward),reverseDialect:dialectCandidates(pair.reverse),sibling:from===to?null:siblingEvidence(family,from,to)};
  },
  exportArchive(expected:string){assertRevision(expected);return encodeFamily(family);},
  preview,
  applyInMemory(expected:string,patch:unknown){
   const next=preview(expected,patch);
   if(next.changed){boundedPush(undo,family);redo.length=0;family=parseFamily(next.next);sequence++;}
   return {revision:revision(),counts:next.counts,history:history()};
  },
  undo(expected:string){return move(expected,'undo');},
  redo(expected:string){return move(expected,'redo');}
 };
}
