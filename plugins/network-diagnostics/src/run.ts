import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { collectNetwork,validateProxyPort,validateDnsServer } from './diagnostics.ts';
import { buildNetworkPackage } from './report.ts';
import { collectQuality } from './curl-evidence.ts';
import { collectSeries,validateSampleCount } from './quality-series.ts';
import { inspectTraceTools } from './trace-tools.ts';
import { collectTraces,type TraceMode,type TraceFamily } from './route-trace.ts';
import { collectGlobalping,parseLocations,type GlobalpingType,type GlobalpingLocation } from './globalping.ts';
import { validateTraceTarget } from './public-ip.ts';
import { collectAsnEvidence } from './asn-evidence.ts';
import { readRouteEvidence,compareRoutes } from './reverse-evidence.ts';
import { validateProfile,makeHistory,readHistory,appendHistory,analyzeHistory,withHistoryLock } from './history.ts';
import { createHash } from 'node:crypto';
import { evaluateMonitor } from './monitor.ts';
import { journalEvents } from './monitor-journal.ts';
export async function runNetworkCli(args:string[]){
 const [output,consent,...options]=args;
 if(!output||!output.endsWith('.lifeos-plugin')||consent!=='--confirm-network-probe'||options.length>16)
  throw Error('Usage: node --experimental-strip-types plugins/network-diagnostics/src/cli.ts <output.lifeos-plugin> --confirm-network-probe [--proxy-port=7890] [--dns-server=1.1.1.1] [--socks-port=7891] [--egress] [--quality-samples=3] [--trace-tools] [--trace=both] [--trace-family=6] [--globalping=ping] [--globalping-from=HK,SG,JP] [--trace-target=1.1.1.1] [--asn-lookup] [--trace-source=<public-IP>] [--reverse-evidence=<file>] [--history-profile=<name>] [--monitor]');
 let port:number|undefined,server:string|undefined,socksPort:number|undefined,egress=false,samples:number|undefined,traceTools=false,trace:TraceMode|undefined,traceFamily:TraceFamily|undefined,globalping:GlobalpingType|undefined,locations:GlobalpingLocation[]|undefined,traceTarget:string|undefined,asnLookup=false,traceSource:string|undefined,reversePath:string|undefined,historyProfile:string|undefined,monitor=false;
 for(const option of options){
  if(/^--proxy-port=[0-9]{1,5}$/.test(option)&&port===undefined)port=validateProxyPort(Number(option.split('=')[1]));
  else if(/^--socks-port=[0-9]{1,5}$/.test(option)&&socksPort===undefined)socksPort=validateProxyPort(Number(option.split('=')[1]));
  else if(option==='--egress'&&!egress)egress=true;
  else if(/^--quality-samples=[2-5]$/.test(option)&&samples===undefined)samples=validateSampleCount(Number(option.split('=')[1]));
  else if(option==='--trace-tools'&&!traceTools)traceTools=true;
  else if(/^--trace=(mtr|nexttrace|both)$/.test(option)&&trace===undefined)trace=option.slice(8) as TraceMode;
  else if(/^--trace-family=[46]$/.test(option)&&traceFamily===undefined)traceFamily=Number(option.slice(15)) as TraceFamily;
  else if(/^--globalping=(ping|traceroute|mtr)$/.test(option)&&globalping===undefined)globalping=option.slice('--globalping='.length) as GlobalpingType;
  else if(option.startsWith('--globalping-from=')&&locations===undefined)locations=parseLocations(option.slice('--globalping-from='.length));
  else if(option.startsWith('--trace-target=')&&traceTarget===undefined)traceTarget=option.slice('--trace-target='.length);
  else if(option==='--asn-lookup'&&!asnLookup)asnLookup=true;
  else if(option.startsWith('--trace-source=')&&traceSource===undefined)traceSource=option.slice('--trace-source='.length);
  else if(option.startsWith('--reverse-evidence=')&&reversePath===undefined)reversePath=option.slice('--reverse-evidence='.length);
  else if(option==='--monitor'&&!monitor)monitor=true;
  else if(option.startsWith('--history-profile=')&&historyProfile===undefined)historyProfile=validateProfile(option.slice('--history-profile='.length));
  else if(option.startsWith('--dns-server=')&&server===undefined)server=validateDnsServer(option.slice('--dns-server='.length));
  else throw Error('Unknown or duplicate option');
 }
 if(traceFamily!==undefined&&trace===undefined)throw Error('--trace-family requires --trace');
 if(locations!==undefined&&globalping===undefined)throw Error('--globalping-from requires --globalping');
 if(traceTarget!==undefined){if(trace===undefined)throw Error('--trace-target requires --trace');validateTraceTarget(traceTarget,traceFamily??4);}
 if(asnLookup&&trace===undefined)throw Error('--asn-lookup requires --trace');
 if((traceSource!==undefined||reversePath!==undefined)&&(!traceSource||!reversePath||trace===undefined||traceTarget===undefined))throw Error('Reverse comparison requires --trace, --trace-target, --trace-source and --reverse-evidence');
 if(traceSource!==undefined)validateTraceTarget(traceSource,traceFamily??4);
 const reverse=reversePath!==undefined?await readRouteEvidence(reversePath):undefined;
 if(monitor&&(!historyProfile||samples===undefined))throw Error('--monitor requires --history-profile and --quality-samples');
 const historyRoot=resolve('.lifeos/network-history');
 const execute=async()=>{
 const previous=historyProfile!==undefined?await readHistory(historyRoot,historyProfile):undefined;
 const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
 const report=await collectNetwork(port,{},server);
 report.quality=await collectQuality(report,{egress,httpPort:port,socksPort});
 if(samples!==undefined)report.series=await collectSeries(samples,port,socksPort);
 if(traceTools)report.traceTools=await inspectTraceTools();
 if(trace!==undefined)report.traces=await collectTraces(trace,traceFamily??4,undefined,traceTarget);
 if(globalping!==undefined)report.globalping=await collectGlobalping({type:globalping,locations:locations??parseLocations('HK,SG,JP')});
 if(report.traces||report.globalping)report.asn=await collectAsnEvidence(report,asnLookup);
 if(reverse&&traceSource)report.comparisons=compareRoutes(report,traceSource,reverse);
 const snapshot=historyProfile!==undefined?makeHistory(report,{profile:historyProfile,httpPort:port,socksPort}):undefined;
 if(snapshot&&previous){
  report.history=analyzeHistory(previous.snapshots,snapshot,previous.skipped);
  if(monitor){
   const config=createHash('sha256').update(JSON.stringify([samples,port??null,socksPort??null,egress,server??null,trace??null,traceFamily??null,traceTarget??null,globalping??null,locations??null,asnLookup])).digest('hex');
   const last=previous.snapshots.filter(s=>s.monitor&&s.checkedAt<snapshot.checkedAt).at(-1)?.monitor;
   snapshot.monitor=evaluateMonitor(snapshot,report.history,config,last);
   report.history.monitor=snapshot.monitor;
  }
 }
 const pkg=buildNetworkPackage(report,manifest);
 const path=resolve(output);
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
 if(snapshot)await appendHistory(historyRoot,snapshot);
 if(snapshot?.monitor)console.log(JSON.stringify({type:'lifeos.network.monitor',profile:snapshot.profile,checkedAt:snapshot.checkedAt,active:snapshot.monitor.active.length,reset:snapshot.monitor.reset,transitions:journalEvents(snapshot)}));
 else console.log('Private snapshot created: '+path+' (inspect and install in /plugins; do not share)');
 };
 if(historyProfile!==undefined)await withHistoryLock(historyRoot,historyProfile,execute);else await execute();
}
