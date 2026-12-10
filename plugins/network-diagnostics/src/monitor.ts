import type { HistorySnapshot,HistoryTrend } from './history.ts';
export type AlertKind='latency-increase'|'success-rate-drop';
export type Alert={kind:AlertKind;key:string;baseline:number};
export type Transition={kind:AlertKind;key:string;state:'opened'|'recovered';baseline:number;observed:number};
export type MonitorState={config:string;active:Alert[];transitions:Transition[];reset:boolean};
function record(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid monitor state');return x as Record<string,unknown>;}
const validKey=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=160&&!/[\u0000-\u001f\u007f]/.test(x);
function metric(x:unknown,max:number):number{if(typeof x!=='number'||!Number.isFinite(x)||x<0||x>max)throw Error('Invalid monitor metric');return x;}
function alert(raw:unknown):Alert{
 const x=record(raw),kind=x.kind;
 if((kind!=='latency-increase'&&kind!=='success-rate-drop')||!validKey(x.key))throw Error('Invalid monitor alert');
 return {kind,key:x.key,baseline:metric(x.baseline,kind==='latency-increase'?10000:100)};
}
const id=(a:Alert)=>a.kind+'|'+a.key;
export function parseMonitor(raw:unknown):MonitorState{
 const x=record(raw);
 if(typeof x.config!=='string'||! /^[a-f0-9]{64}$/.test(x.config)||typeof x.reset!=='boolean'||!Array.isArray(x.active)||x.active.length>24||!Array.isArray(x.transitions)||x.transitions.length>48)throw Error('Invalid monitor state');
 const active=x.active.map(alert);
 if(new Set(active.map(id)).size!==active.length)throw Error('Duplicate monitor alert');
 const transitions:Transition[]=x.transitions.map(v=>{
  const a=alert(v),r=record(v);
  if(r.state!=='opened'&&r.state!=='recovered')throw Error('Invalid monitor transition');
  return {...a,state:r.state,observed:metric(r.observed,a.kind==='latency-increase'?10000:100)};
 });
 return {config:x.config,active,transitions,reset:x.reset};
}
const pointKey=(p:HistorySnapshot['points'][number])=>[p.target,p.path,p.port,p.attempted].filter(v=>v!==null).join(' / ');
function observed(p:HistorySnapshot['points'][number]|undefined,kind:AlertKind):number|null{
 if(!p)return null;
 if(kind==='latency-increase')return p.successful>=2?p.medianMs:null;
 return p.unavailable===0?Math.round(p.successful/(p.successful+p.failed)*1000)/10:null;
}
/** Active incidents retain the original baseline. Missing/invalid measurements never recover incidents. */
export function evaluateMonitor(current:HistorySnapshot,trend:HistoryTrend,config:string,previous?:MonitorState):MonitorState{
 const reset=Boolean(previous&&previous.config!==config);
 const active=new Map((reset?[]:previous?.active??[]).map(a=>[id(a),a]));
 const transitions:Transition[]=[];
 for(const [key,a] of active){
  const v=observed(current.points.find(p=>pointKey(p)===a.key),a.kind);
  if(v===null)continue;
  const recovered=a.kind==='latency-increase'?v<=a.baseline*1.5&&v-a.baseline<50:v>=a.baseline-10;
  if(recovered){active.delete(key);transitions.push({...a,state:'recovered',observed:v});}
 }
 if(!reset){
  for(const e of trend.events){
   if(e.kind!=='latency-increase'&&e.kind!=='success-rate-drop')continue;
   const a:Alert={kind:e.kind,key:e.key,baseline:Number.parseFloat(e.before)},key=id(a);
   if(active.has(key)||transitions.some(t=>id(t)===key))continue;
   const value=observed(current.points.find(p=>pointKey(p)===a.key),a.kind);
   if(value===null)continue;
   active.set(key,a);transitions.push({...a,state:'opened',observed:value});
  }
 }
 return parseMonitor({config,active:[...active.values()],transitions,reset});
}
