import { planDiagnosticJob,type DiagnosticRequest } from './job-plan.ts';
import { projectDiagnosticJob,type JobView } from './job-view.ts';
import type { MonitorConfig } from './monitor-config.ts';
export type Draft={profile:string;samples:string;egress:boolean;httpEnabled:boolean;httpPort:string;socksEnabled:boolean;socksPort:string;traceEnabled:boolean;traceTool:'mtr'|'nexttrace';traceFamily:4|6;traceTarget:string;scheduled:boolean;intervalMinutes:string};
export type Field='profile'|'samples'|'httpPort'|'socksPort'|'traceTarget'|'intervalMinutes'|'request';
export type EditResult={valid:true;request:DiagnosticRequest;view:JobView}|{valid:false;errors:Partial<Record<Field,string>>;view:null};
export function defaultDraft():Draft{return {profile:'home',samples:'3',egress:false,httpEnabled:false,httpPort:'7890',socksEnabled:false,socksPort:'7891',traceEnabled:false,traceTool:'mtr',traceFamily:4,traceTarget:'1.1.1.1',scheduled:false,intervalMinutes:'30'};}
function int(input:string,min:number,max:number):number|null{
 if(!/^[0-9]{1,5}$/.test(input))return null;
 const n=Number(input);return n>=min&&n<=max?n:null;
}
/** Pure draft validation. Disabled fields are excluded, never emitted as implicit requests. */
export function previewDraft(d:Draft):EditResult{
 const errors:Partial<Record<Field,string>>={};
 if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(d.profile))errors.profile='档案名须为 1–32 个字母、数字、下划线或连字符，首位为字母或数字';
 const samples=int(d.samples,2,5);if(samples===null)errors.samples='每条路径采样 2–5 次';
 const http=d.httpEnabled?int(d.httpPort,1,65535):null;if(d.httpEnabled&&http===null)errors.httpPort='端口须为 1–65535 的整数';
 const socks=d.socksEnabled?int(d.socksPort,1,65535):null;if(d.socksEnabled&&socks===null)errors.socksPort='端口须为 1–65535 的整数';
 const interval=d.scheduled?int(d.intervalMinutes,15,1440):null;if(d.scheduled&&interval===null)errors.intervalMinutes='间隔须为 15–1440 分钟';
 if(d.traceEnabled){
  try{planDiagnosticJob({schema:1,monitor:{schema:1,profile:'validation',samples:2,egress:false,trace:{tool:d.traceTool,family:d.traceFamily,target:d.traceTarget}},trigger:{kind:'manual'}});}
  catch{errors.traceTarget='请输入与地址族匹配的获准公共 IP';}
 }
 if(Object.keys(errors).length)return {valid:false,errors,view:null};
 const monitor:MonitorConfig={schema:1,profile:d.profile,samples:samples!,egress:d.egress};
 if(http!==null)monitor.httpPort=http;if(socks!==null)monitor.socksPort=socks;
 if(d.traceEnabled)monitor.trace={tool:d.traceTool,family:d.traceFamily,target:d.traceTarget};
 const trigger:DiagnosticRequest['trigger']=d.scheduled?{kind:'scheduled',intervalMinutes:interval!}:{kind:'manual'};
 try{const request=planDiagnosticJob({schema:1,monitor,trigger}).request;return {valid:true,request,view:projectDiagnosticJob(request)};}
 catch{return {valid:false,errors:{request:'配置校验失败'},view:null};}
}
/** Restore only normalized configuration. No saved authorization or runtime state. */
export function draftFromRequest(raw:unknown):Draft{
 const {request}=planDiagnosticJob(raw),m=request.monitor,t=request.trigger;
 return {...defaultDraft(),profile:m.profile,samples:String(m.samples),egress:m.egress,httpEnabled:m.httpPort!==undefined,httpPort:String(m.httpPort??7890),socksEnabled:m.socksPort!==undefined,socksPort:String(m.socksPort??7891),traceEnabled:m.trace!==undefined,traceTool:m.trace?.tool??'mtr',traceFamily:m.trace?.family??4,traceTarget:m.trace?.target??'1.1.1.1',scheduled:t.kind==='scheduled',intervalMinutes:String(t.kind==='scheduled'?t.intervalMinutes:30)};
}
