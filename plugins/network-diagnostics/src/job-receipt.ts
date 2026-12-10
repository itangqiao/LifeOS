import { planDiagnosticJob,type JobPlan } from './job-plan.ts';
type StageId=JobPlan['stages'][number]['id'];
export type ReceiptIdentity={runId:string;installationId:string;approvalId:string};
type Event={sequence:number;at:string}&({type:'run-started'}|{type:'stage-started';stage:StageId}|{type:'stage-finished';stage:StageId;outcome:'ok'|'failed'}|{type:'run-finished';outcome:'completed'|'failed'|'cancelled'});
export type ReceiptProjection={source:'untrusted-fixture';identity:ReceiptIdentity;digest:string;state:'not-started'|'running'|'completed'|'failed'|'cancelled';stages:{id:StageId;state:'pending'|'running'|'ok'|'failed'|'interrupted'}[];finishedStages:number;totalStages:number;lastObservedAt:string|null;executionAuthority:false};
const invalid=()=>Error('Invalid diagnostic receipt');
function obj(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))throw invalid();return x as Record<string,unknown>;}
function exact(x:Record<string,unknown>,keys:string[]):void{if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw invalid();}
function token(x:unknown):string{if(typeof x!=='string'||! /^[A-Za-z0-9_-]{1,100}$/.test(x))throw invalid();return x;}
function iso(x:unknown):string{if(typeof x!=='string'||!Number.isFinite(Date.parse(x))||new Date(x).toISOString()!==x)throw invalid();return x;}
/** Strict offline fixture validation. An identity match is not authentication or permission. */
export function projectReceiptFixture(request:unknown,expected:ReceiptIdentity,raw:unknown):ReceiptProjection{
 const plan=planDiagnosticJob(request),r=obj(raw);exact(r,['schema','runId','installationId','approvalId','digest','events']);
 const identity={runId:token(r.runId),installationId:token(r.installationId),approvalId:token(r.approvalId)};
 for(const key of ['runId','installationId','approvalId'] as const)if(identity[key]!==token(expected[key]))throw invalid();
 if(r.schema!==1||r.digest!==plan.digest||!Array.isArray(r.events)||r.events.length>2+plan.stages.length*2)throw invalid();
 const stages:ReceiptProjection['stages']=plan.stages.map(s=>({id:s.id,state:'pending'}));
 let state:ReceiptProjection['state']='not-started',cursor=0,last:string|null=null;
 for(const [i,value] of r.events.entries()){
  const e=obj(value),type=e.type,at=iso(e.at);
  if(e.sequence!==i+1||(last!==null&&at<last)||state==='completed'||state==='failed'||state==='cancelled')throw invalid();
  last=at;
  if(type==='run-started'){
   exact(e,['sequence','at','type']);if(state!=='not-started')throw invalid();state='running';continue;
  }
  if(state!=='running')throw invalid();
  const current=stages[cursor];
  if(type==='stage-started'){
   exact(e,['sequence','at','type','stage']);
   if(!current||current.id!==e.stage||current.state!=='pending'||stages.some(s=>s.state==='failed'))throw invalid();
   current.state='running';
  }else if(type==='stage-finished'){
   exact(e,['sequence','at','type','stage','outcome']);
   if(!current||current.id!==e.stage||current.state!=='running'||(e.outcome!=='ok'&&e.outcome!=='failed'))throw invalid();
   current.state=e.outcome;cursor++;
  }else if(type==='run-finished'){
   exact(e,['sequence','at','type','outcome']);
   if(e.outcome==='completed'){
    if(!stages.every(s=>s.state==='ok'))throw invalid();state='completed';
   }else if(e.outcome==='failed'){
    if(!stages.some(s=>s.state==='failed')||stages.some(s=>s.state==='running'))throw invalid();state='failed';
   }else if(e.outcome==='cancelled'){
    if(stages.some(s=>s.state==='failed')||stages.every(s=>s.state==='ok'))throw invalid();
    if(current?.state==='running')current.state='interrupted';state='cancelled';
   }else throw invalid();
  }else throw invalid();
 }
 return {source:'untrusted-fixture',identity,digest:plan.digest,state,stages,finishedStages:stages.filter(s=>s.state==='ok'||s.state==='failed').length,totalStages:stages.length,lastObservedAt:last,executionAuthority:false};
}
