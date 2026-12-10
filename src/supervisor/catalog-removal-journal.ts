import { createHash,randomUUID } from 'node:crypto';
import { parseManifest,type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';
import { assertSupportedCatalog,planCatalogWrite,validatedCatalogOrder,type CatalogWriteRecord } from './catalog-write-plan.ts';
import { planOwnedResources } from './catalog-ownership.ts';

export type RemovalStep={id:string;source:'static'|'managed';revision:string;manifestHash:string};
export type RemovalJournal={schema:1|2;rootBinding?:string;operationId:string;target:string;data:'keep';steps:RemovalStep[];completed:number;planHash:string};
const hash=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const idPattern=/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;
const manifestHash=(m:PluginManifest)=>hash(parseManifest(m));
function identity(j:RemovalJournal){return {schema:j.schema,operationId:j.operationId,target:j.target,data:j.data,steps:j.steps,...(j.schema===2?{rootBinding:j.rootBinding}:{})};}
export function validateRemovalJournal(raw:unknown):RemovalJournal{
 const j=raw as RemovalJournal;
 if(!j||![1,2].includes(j.schema)||typeof j.operationId!=='string'||!uuid.test(j.operationId)||j.data!=='keep'||typeof j.target!=='string'||!idPattern.test(j.target)||
  !Array.isArray(j.steps)||!j.steps.length||j.steps.length>200||!Number.isInteger(j.completed)||j.completed<0||j.completed>j.steps.length||
  typeof j.planHash!=='string'||!hex.test(j.planHash)||(j.schema===1?(Object.keys(j).length!==7||j.rootBinding!==undefined):(Object.keys(j).length!==8||typeof j.rootBinding!=='string'||!hex.test(j.rootBinding))))throw Error('invalid removal journal');
 const seen=new Set<string>();
 for(const s of j.steps){
  if(!s||Object.keys(s).length!==4||typeof s.id!=='string'||s.id.length>96||!idPattern.test(s.id)||seen.has(s.id)||
   !['static','managed'].includes(s.source)||typeof s.revision!=='string'||!s.revision.trim()||s.revision.length>256||
   typeof s.manifestHash!=='string'||!hex.test(s.manifestHash))throw Error('invalid removal journal step');
  seen.add(s.id);
 }
 if(j.steps.at(-1)!.id!==j.target||hash(identity(j))!==j.planHash)throw Error('invalid removal journal integrity');
 return j;
}
/** Prepare an internal keep-data saga. Caller must validate current approval,
 * ownership, receipts and explicit operator decision under authoritative locks.
 * All targets must have been explicitly disabled before preparing this plan.
 * This module does not execute registry writes or authorize removal. */
export function prepareRemovalJournal(records:readonly CatalogWriteRecord[],target:string,rootBinding?:string){
 assertSupportedCatalog(records);
 const graph=planCatalogWrite(records,{action:'uninstall',id:target});
 const byId=new Map(records.map(r=>[r.manifest.id,r]));
 const steps=graph.affected.map(id=>{
  const r=byId.get(id)!;
  if(r.desiredEnabled)throw Error('disable plugin before joint removal: '+id);
  return {id,source:r.source,revision:r.revision,manifestHash:manifestHash(r.manifest)};
 });
 const base={schema:rootBinding===undefined?1 as const:2 as const,operationId:randomUUID(),target,data:'keep' as const,steps,...(rootBinding===undefined?{}:{rootBinding})};
 const journal=validateRemovalJournal({...base,completed:0,planHash:hash(base)});
 return {journal,resources:planOwnedResources(records,graph.affected,'keep'),sharedImages:'retain' as const,audit:'retain' as const};
}
/** Recovery observation under authoritative locks. A missing next target can
 * mean the previous step committed before its journal update. Never infer
 * completion from an absent later target, a replaced identity, or a newly
 * introduced dependent. Return a proposed checkpoint, never mutate records. */
export function reconcileRemovalJournal(journal:RemovalJournal,records:readonly CatalogWriteRecord[]){
 const j=validateRemovalJournal(journal);
 assertSupportedCatalog(records);
 const byId=new Map(records.map(r=>[r.manifest.id,r]));
 let observed=0,foundPresent=false;
 for(const step of j.steps){
  const r=byId.get(step.id);
  if(!r){
   if(foundPresent)throw Error('non-prefix removal state; manual recovery required');
   observed++;continue;
  }
  foundPresent=true;
  if(r.source!==step.source||r.revision!==step.revision||manifestHash(r.manifest)!==step.manifestHash||r.desiredEnabled)throw Error('removal target changed; manual recovery required');
 }
 if(observed<j.completed||observed>j.completed+1)throw Error('ambiguous removal checkpoint; manual recovery required');
 if(observed<j.steps.length){
  const next=planCatalogWrite(records,{action:'uninstall',id:j.target});
  const remaining=j.steps.slice(observed).map(s=>s.id);
  if(next.affected.length!==remaining.length||next.affected.some((id,i)=>id!==remaining[i]))throw Error('removal scope changed; manual recovery required');
 }
 return {journal:{...j,completed:observed},next:j.steps[observed]??null,complete:observed===j.steps.length};
}
