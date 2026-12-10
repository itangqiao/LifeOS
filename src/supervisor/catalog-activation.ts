import { validatedCatalogOrder,type CatalogWriteRecord } from './catalog-write-plan.ts';

export type ManagedAdmission = 'ready' | 'blocked' | 'unknown';
export type CatalogActivationRecord = CatalogWriteRecord & { admission?:ManagedAdmission };
export type CatalogEligibility = {
 id:string;desiredEnabled:boolean;eligible:boolean;blockedBy:string[];
 admission:ManagedAdmission|'static';
};

/** Internal planning only. Eligibility is a graph predicate, not an assertion
 * that a process is running, healthy, approved at execution time or stopped.
 * Absent managed admission evidence is deliberately unknown/fail-closed.
 */
export function catalogEligibility(records:readonly CatalogActivationRecord[]):CatalogEligibility[]{
 const order=validatedCatalogOrder(records),byId=new Map(records.map(r=>[r.manifest.id,r]));
 const states=new Map<string,CatalogEligibility>();
 for(const m of order){
  const r=byId.get(m.id)!;
  const admission=r.source==='static'?'static':r.admission??'unknown';
  if(!['static','ready','blocked','unknown'].includes(admission)||r.source==='managed'&&admission==='static')throw Error('invalid managed admission evidence');
  const blockedBy=[...(m.parent?[m.parent]:[]),...m.dependencies.map(d=>d.id)].filter(id=>!states.get(id)?.eligible);
  states.set(m.id,{id:m.id,desiredEnabled:r.desiredEnabled,eligible:r.desiredEnabled&&(admission==='static'||admission==='ready')&&blockedBy.length===0,blockedBy,admission});
 }
 return [...states.values()];
}

/** Simulate a single desired-state update. Descendants retain their preference.
 * All affected dependents must be reconciled on disable, including already
 * ineligible ones which might still have a running process. Runtime stop,
 * scheduling barriers, revision checks under locks and persistence remain
 * the coordinator's responsibility; this function performs no side effects.
 */
export function planCatalogActivation(records:readonly CatalogActivationRecord[],request:{id:string;enabled:boolean;revision:string}){
 const before=catalogEligibility(records),target=records.find(r=>r.manifest.id===request.id);
 if(!target)throw Error('plugin not installed: '+request.id);
 if(typeof request.enabled!=='boolean')throw Error('invalid activation state');
 if(target.revision!==request.revision)throw Error('stale catalog activation revision');
 const after=catalogEligibility(records.map(r=>r.manifest.id===request.id?{...r,desiredEnabled:request.enabled}:r));
 const next=after.find(s=>s.id===request.id)!;
 if(request.enabled&&!next.eligible)throw Error('plugin cannot activate: '+(next.blockedBy.length?next.blockedBy.join(', '):next.admission));
 const previous=new Map(before.map(s=>[s.id,s])),following=new Map(after.map(s=>[s.id,s]));
 const affected=new Set([request.id]);
 for(const m of validatedCatalogOrder(records)){
  if((m.parent&&affected.has(m.parent))||m.dependencies.some(d=>affected.has(d.id)))affected.add(m.id);
 }
 return {
  id:request.id,desiredChanged:target.desiredEnabled!==request.enabled,
  after,
  eligibilityLost:before.filter(s=>s.eligible&&!following.get(s.id)!.eligible).reverse().map(s=>s.id),
  eligibilityGained:after.filter(s=>s.eligible&&!previous.get(s.id)!.eligible).map(s=>s.id),
  reconcileOnDisable:request.enabled?[]:before.filter(s=>affected.has(s.id)).reverse().map(s=>s.id)
 };
}
