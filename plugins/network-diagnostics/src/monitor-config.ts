import { validateProfile } from './history.ts';
import { validateProxyPort } from './diagnostics.ts';
import { validateSampleCount } from './quality-series.ts';
import { validateTraceTarget } from './public-ip.ts';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
export type MonitorConfig={schema:1;profile:string;samples:number;egress:boolean;httpPort?:number;socksPort?:number;trace?:{tool:'mtr'|'nexttrace';family:4|6;target:string}};
export function parseMonitorConfig(raw:unknown):MonitorConfig{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid monitor config');
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!['schema','profile','samples','egress','httpPort','socksPort','trace'].includes(k))||x.schema!==1||typeof x.profile!=='string'||typeof x.samples!=='number'||typeof x.egress!=='boolean')throw Error('Invalid monitor config');
 const config:MonitorConfig={schema:1,profile:validateProfile(x.profile),samples:validateSampleCount(x.samples),egress:x.egress};
 for(const key of ['httpPort','socksPort'] as const){if(x[key]!==undefined){if(typeof x[key]!=='number')throw Error('Invalid proxy port');config[key]=validateProxyPort(x[key]);}}
 if(x.trace!==undefined){
  if(!x.trace||typeof x.trace!=='object'||Array.isArray(x.trace))throw Error('Invalid trace config');
  const t=x.trace as Record<string,unknown>;
  if(Object.keys(t).length!==3||(t.tool!=='mtr'&&t.tool!=='nexttrace')||(t.family!==4&&t.family!==6)||typeof t.target!=='string')throw Error('Invalid trace config');
  config.trace={tool:t.tool,family:t.family,target:validateTraceTarget(t.target,t.family)};
 }
 return config;
}
export function monitorArgs(c:MonitorConfig):string[]{
 const config=parseMonitorConfig(c);
 const args=[join('.lifeos','exports','network-monitor',config.profile+'-'+Date.now()+'-'+randomUUID()+'.lifeos-plugin'),'--confirm-network-probe','--monitor','--history-profile='+config.profile,'--quality-samples='+config.samples];
 if(config.egress)args.push('--egress');
 if(config.httpPort!==undefined)args.push('--proxy-port='+config.httpPort);
 if(config.socksPort!==undefined)args.push('--socks-port='+config.socksPort);
 if(config.trace)args.push('--trace='+config.trace.tool,'--trace-family='+config.trace.family,'--trace-target='+config.trace.target);
 return args;
}
