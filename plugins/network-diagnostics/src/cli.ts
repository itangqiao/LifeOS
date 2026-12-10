import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { collectNetwork,validateProxyPort,validateDnsServer } from './diagnostics.ts';
import { buildNetworkPackage } from './report.ts';
import { collectQuality } from './curl-evidence.ts';
import { collectSeries,validateSampleCount } from './quality-series.ts';
import { inspectTraceTools } from './trace-tools.ts';
import { collectTraces,type TraceMode,type TraceFamily } from './route-trace.ts';
async function main(){
 const [output,consent,...options]=process.argv.slice(2);
 if(!output||!output.endsWith('.lifeos-plugin')||consent!=='--confirm-network-probe'||options.length>8)
  throw Error('Usage: node --experimental-strip-types plugins/network-diagnostics/src/cli.ts <output.lifeos-plugin> --confirm-network-probe [--proxy-port=7890] [--dns-server=1.1.1.1] [--socks-port=7891] [--egress] [--quality-samples=3] [--trace-tools] [--trace=both] [--trace-family=6]');
 let port:number|undefined,server:string|undefined,socksPort:number|undefined,egress=false,samples:number|undefined,traceTools=false,trace:TraceMode|undefined,traceFamily:TraceFamily|undefined;
 for(const option of options){
  if(/^--proxy-port=[0-9]{1,5}$/.test(option)&&port===undefined)port=validateProxyPort(Number(option.split('=')[1]));
  else if(/^--socks-port=[0-9]{1,5}$/.test(option)&&socksPort===undefined)socksPort=validateProxyPort(Number(option.split('=')[1]));
  else if(option==='--egress'&&!egress)egress=true;
  else if(/^--quality-samples=[2-5]$/.test(option)&&samples===undefined)samples=validateSampleCount(Number(option.split('=')[1]));
  else if(option==='--trace-tools'&&!traceTools)traceTools=true;
  else if(/^--trace=(mtr|nexttrace|both)$/.test(option)&&trace===undefined)trace=option.slice(8) as TraceMode;
  else if(/^--trace-family=[46]$/.test(option)&&traceFamily===undefined)traceFamily=Number(option.slice(15)) as TraceFamily;
  else if(option.startsWith('--dns-server=')&&server===undefined)server=validateDnsServer(option.slice('--dns-server='.length));
  else throw Error('Unknown or duplicate option');
 }
 if(traceFamily!==undefined&&trace===undefined)throw Error('--trace-family requires --trace');
 const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
 const report=await collectNetwork(port,{},server);
 report.quality=await collectQuality(report,{egress,httpPort:port,socksPort});
 if(samples!==undefined)report.series=await collectSeries(samples,port,socksPort);
 if(traceTools)report.traceTools=await inspectTraceTools();
 if(trace!==undefined)report.traces=await collectTraces(trace,traceFamily??4);
 const pkg=buildNetworkPackage(report,manifest);
 const path=resolve(output);
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
 console.log('Private snapshot created: '+path+' (inspect and install in /plugins; do not share)');
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Network diagnostics failed');process.exitCode=1;});
