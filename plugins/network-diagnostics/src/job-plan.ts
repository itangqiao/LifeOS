import { createHash } from 'node:crypto';
import { parseMonitorConfig,type MonitorConfig } from './monitor-config.ts';
import { QUALITY_TARGETS } from './curl-evidence.ts';

export type DiagnosticRequest={schema:1;monitor:MonitorConfig;trigger:{kind:'manual'}|{kind:'scheduled';intervalMinutes:number}};
export type Stage={id:'local'|'quality'|'series'|'trace'|'history'|'report';label:string;requires:string[];requestUpperBound:number|null};
export type JobPlan={schema:1;request:DiagnosticRequest;digest:string;stages:Stage[];qualitySamplesUpperBound:number;permissionIntents:string[];execution:'blocked-pending-kernel-contract'};
function object(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid diagnostic request');
 return value as Record<string,unknown>;
}
function exact(x:Record<string,unknown>,keys:string[]):void{
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error('Unexpected diagnostic request fields');
}
/** Pure preview. No authorization, execution, scheduler registration, filesystem access or network. */
export function parseDiagnosticRequest(raw:unknown):DiagnosticRequest{
 const x=object(raw);exact(x,['schema','monitor','trigger']);
 if(x.schema!==1)throw Error('Unsupported diagnostic request schema');
 const monitor=parseMonitorConfig(x.monitor),t=object(x.trigger);
 let trigger:DiagnosticRequest['trigger'];
 if(t.kind==='manual'){exact(t,['kind']);trigger={kind:'manual'};}
 else if(t.kind==='scheduled'){
  exact(t,['kind','intervalMinutes']);
  const interval=t.intervalMinutes;
  if(typeof interval!=='number'||!Number.isInteger(interval)||interval<15||interval>1440)throw Error('Monitoring interval must be an integer between 15 and 1440 minutes');
  trigger={kind:'scheduled',intervalMinutes:interval};
 }else throw Error('Unknown diagnostic trigger');
 return {schema:1,monitor,trigger};
}
/** Permission intent names belong to this prototype only; they are not SDK capabilities. */
export function planDiagnosticJob(raw:unknown):JobPlan{
 const request=parseDiagnosticRequest(raw),m=request.monitor;
 const paths=2+Number(m.httpPort!==undefined)+Number(m.socksPort!==undefined);
 const qualitySamplesUpperBound=QUALITY_TARGETS.length*paths*m.samples;
 const stages:Stage[]=[
  {id:'local',label:'本机接口、DNS、网关与 TLS',requires:['host-network-read','fixed-target-network'],requestUpperBound:null},
 ];
 if(m.httpPort!==undefined)stages[0].requires.push('explicit-loopback-http');
 if(m.egress||m.socksPort!==undefined){
  stages.push({id:'quality',label:'出口或 SOCKS5 质量证据',requires:['fixed-target-network',...(m.egress?['public-egress-observation']:[]),...(m.httpPort!==undefined&&m.egress?['explicit-loopback-http']:[]),...(m.socksPort!==undefined?['explicit-loopback-socks']:[])],requestUpperBound:m.egress?paths:1});
 }
 stages.push({id:'series',label:'多目标 HTTPS 采样',requires:['fixed-target-network',...(m.httpPort!==undefined?['explicit-loopback-http']:[]),...(m.socksPort!==undefined?['explicit-loopback-socks']:[])],requestUpperBound:qualitySamplesUpperBound});
 if(m.trace)stages.push({id:'trace',label:'授权公共目标 ICMP 逐跳探测',requires:['authorized-public-target','trusted-trace-executable'],requestUpperBound:null});
 stages.push({id:'history',label:'档案与异常状态',requires:['owned-history-write'],requestUpperBound:0},{id:'report',label:'私有报告与事件输出',requires:['owned-report-write'],requestUpperBound:0});
 const permissionIntents=[...new Set(stages.flatMap(s=>s.requires))];
 if(request.trigger.kind==='scheduled')permissionIntents.push('persistent-schedule');
 const digest=createHash('sha256').update(JSON.stringify(request)).digest('hex');
 return {schema:1,request,digest,stages,qualitySamplesUpperBound,permissionIntents,execution:'blocked-pending-kernel-contract'};
}
