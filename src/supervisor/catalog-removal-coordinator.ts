import { normalizeRemovalRoots,captureRemovalRootBinding,assertRemovalRootBinding,boundRemovalToken,type RemovalRoots } from './catalog-removal-roots.ts';
import { FilesystemSupervisor } from './filesystem.ts';
import { ManagedTools } from './managed-tools.ts';
import { RuntimeApprovals } from './runtime-approvals.ts';
import { RunReceipts,assertNoUnresolvedRuns } from './run-receipts.ts';
import { readManagedCatalogPeer } from './managed-registry.ts';
import { planCatalogWrite } from './catalog-write-plan.ts';
import { prepareRemovalJournal,reconcileRemovalJournal,type RemovalJournal } from './catalog-removal-journal.ts';
import { withCatalogRemovalJournal,CATALOG_WRITE_LOCK_NAME,type RemovalScope } from './catalog-write-lock.ts';
import { observeRemovalJournal,type RemovalJournalStore } from './catalog-removal-store.ts';

type Roots=RemovalRoots;
// Internal test seam, invoked only at fully released registry/receipt locks.
type StepObserver=(phase:'removed'|'checkpointed',id:string)=>Promise<void>;
/** Local keep-data executor. CLI invokes the same checked operations; no HTTP entry. Caller supplies
 * the same owner-controlled roots as production; never run alongside old
 * uncoordinated writers. A failure leaves the journal as a recovery barrier. */
export class CatalogRemovalCoordinator{
 private roots:Roots;
 private statics:FilesystemSupervisor;
 private managed:ManagedTools;
 private observeStep:StepObserver|undefined;
 constructor(roots:Roots,observeStep?:StepObserver){
  this.observeStep=observeStep;
  this.roots=normalizeRemovalRoots(roots);
  this.statics=new FilesystemSupervisor(this.roots.static,this.roots.managed,this.roots.runtime);
  const receipts=new RunReceipts(this.roots.runtime);
  this.managed=new ManagedTools(this.roots.managed,{coordinationRoot:this.roots.static,approvals:new RuntimeApprovals(this.roots.approval),
   preflight:async()=>{throw Error('removal coordinator cannot install');},run:async()=>{throw Error('removal coordinator cannot run');},
   assertNoUnresolved:id=>receipts.locked(async root=>assertNoUnresolvedRuns(await receipts.list(root),id))});
 }
 private async catalog(){return [...await this.statics.catalogWriteRecords(),...await readManagedCatalogPeer(this.roots.managed)];}
 /** Lock-free read-only checkpoint observation, not a promise that a step has
  * not already committed. No transaction recovery or filesystem creation. */
 status(){return observeRemovalJournal(this.roots.static,CATALOG_WRITE_LOCK_NAME);}
 /** Preview produces a full graph revision token; it does not publish a
  * journal, authorize deletion or expose a physical path. */
 async preview(target:string){
  return withCatalogRemovalJournal(this.roots.static,async store=>{
   if(await store.current())throw Error('existing removal journal requires recovery');
   const binding=await captureRemovalRootBinding(this.roots,true);
   const records=await this.catalog(),graph=planCatalogWrite(records,{action:'uninstall',id:target});
   const plan=prepareRemovalJournal(records,target,binding);
   return {target,token:boundRemovalToken(graph.token,binding),affected:graph.affected,resources:plan.resources,data:'keep' as const};
  });
 }
 async start(target:string,token:string,confirmTarget:string){
  if(confirmTarget!==target)throw Error('confirm exact removal target');
  return withCatalogRemovalJournal(this.roots.static,async(store,scope)=>{
   if(await store.current())throw Error('existing removal journal requires recovery');
   const binding=await captureRemovalRootBinding(this.roots);
   const records=await this.catalog(),graph=planCatalogWrite(records,{action:'uninstall',id:target});
   if(boundRemovalToken(graph.token,binding)!==token)throw Error('stale joint removal plan');
   const {journal}=prepareRemovalJournal(records,target,binding);
   await this.preflight(scope,journal);
   await assertRemovalRootBinding(this.roots,journal.rootBinding);
   await store.begin(journal);
   return this.execute(store,scope,journal);
  });
 }
 async resume(planHash:string){
  return withCatalogRemovalJournal(this.roots.static,async(store,scope)=>{
   const journal=await store.current();
   if(!journal||journal.planHash!==planHash)throw Error('matching removal journal required');
   return this.execute(store,scope,journal);
  });
 }
 private async preflight(scope:RemovalScope,journal:RemovalJournal){
  const remaining=journal.steps.slice(journal.completed);
  await this.statics.preflightJournalRemoval(scope,remaining.filter(s=>s.source==='static').map(s=>s.id));
  await this.managed.preflightJournalRemoval(scope,remaining.filter(s=>s.source==='managed').map(s=>s.id));
 }
 private async execute(store:RemovalJournalStore,scope:RemovalScope,initial:RemovalJournal){
  let journal=initial;
  for(;;){
   await assertRemovalRootBinding(this.roots,journal.rootBinding);
   const observed=reconcileRemovalJournal(journal,await this.catalog());
   if(observed.journal.completed!==journal.completed)journal=await store.checkpoint(observed.journal,journal.completed);
   if(observed.complete){
    await store.clearCompleted(journal.planHash);
    return {operationId:journal.operationId,removed:journal.steps.map(s=>s.id),data:'keep' as const,sharedImagesRetained:true,auditRetained:true};
   }
   const next=observed.next!;
   // Recheck all remaining targets before each irreversible registry step.
   await this.preflight(scope,journal);
   await assertRemovalRootBinding(this.roots,journal.rootBinding);
   if(next.source==='static')await this.statics.removeJournalStep(scope,journal.planHash,next.id);
   else await this.managed.removeJournalStep(scope,journal.planHash,next.id);
   await this.observeStep?.('removed',next.id);
   await assertRemovalRootBinding(this.roots,journal.rootBinding);
   const after=reconcileRemovalJournal(journal,await this.catalog());
   if(after.journal.completed!==journal.completed+1)throw Error('removal step not durably observed');
   journal=await store.checkpoint(after.journal,journal.completed);
   await this.observeStep?.('checkpointed',next.id);
  }
 }
}

export function localCatalogRemoval(){
 return new CatalogRemovalCoordinator({
  static:process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store',
  managed:process.env.LIFEOS_MANAGED_HOME??'.lifeos/managed-tools',
  runtime:process.env.LIFEOS_RUNTIME_HOME??'.lifeos/runtime-runs',
  approval:process.env.LIFEOS_APPROVAL_HOME??'.lifeos/runtime-approvals'
 });
}
