import {changeFocus,parseFamily,queryPair,memoizeCalculator,type Family,type Calculator} from './model.ts';
import {projectGraph,type GraphOptions} from './projection.ts';
import {dialectCandidates} from './dialect.ts';
import {siblingEvidence} from './siblings.ts';
import {archiveRevision,previewEdits} from './edit-preview.ts';
/** Host-neutral workbench model: views are derived; previews never persist. */
export function createWorkbench(input:Family,calculate:Calculator){
 let family=parseFamily(input);
 const cached=memoizeCalculator(calculate);
 return {
  view(options:GraphOptions={}){return {revision:archiveRevision(family),graph:projectGraph(family,options)};},
  members(){return family.people.map(({localTitle,...p})=>({...p}));},
  pair(from:string,to:string){
   const pair=queryPair(family,from,to,cached);
   return {...pair,forwardDialect:dialectCandidates(pair.forward),reverseDialect:dialectCandidates(pair.reverse),sibling:from===to?null:siblingEvidence(family,from,to)};
  },
  preview(revision:string,patch:unknown){return previewEdits(family,revision,patch);},
  // Explicitly in-memory for fictional prototype; host must implement durable
  // revision checks and authorization independently before production use.
  applyInMemory(revision:string,patch:unknown){
   const next=previewEdits(family,revision,patch);
   family=parseFamily(next.next);
   return {revision:next.afterRevision,counts:next.counts};
  }
 };
}
