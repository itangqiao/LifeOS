import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { collectNetwork,validateProxyPort,validateDnsServer } from './diagnostics.ts';
import { buildNetworkPackage } from './report.ts';
import { collectQuality } from './curl-evidence.ts';
import { collectSeries,validateSampleCount } from './quality-series.ts';
import { inspectTraceTools } from './trace-tools.ts';
async function main(){
 const [output,consent,...options]=process.argv.slice(2);
 if(!output||!output.endsWith('.lifeos-plugin')||consent!=='--confirm-network-probe'||options.length>6)
  throw Error('Usage: node --experimental-strip-types plugins/network-diagnostics/src/cli.ts <output.lifeos-plugin> --confirm-network-probe [--proxy-port=7890] [--dns-server=1.1.1.1] [--socks-port=7891] [--egress] [--quality-samples=3] [--trace-tools]');
 let port:number|undefined,server:string|undefined,socksPort:number|undefined,egress=false,samples:number|undefined,traceTools=false;
 for(const option of options){
  if(/^--proxy-port=[0-9]{1,5}$/.test(option)&&port===undefined)port=validateProxyPort(Number(option.split('=')[1]));
  else if(/^--socks-port=[0-9]{1,5}$/.test(option)&&socksPort===undefined)socksPort=validateProxyPort(Number(option.split('=')[1]));
  else if(option==='--egress'&&!egress)egress=true;
  else if(/^--quality-samples=[2-5]$/.test(option)&&samples===undefined)samples=validateSampleCount(Number(option.split('=')[1]));
  else if(option==='--trace-tools'&&!traceTools)traceTools=true;
  else if(option.startsWith('--dns-server=')&&server===undefined)server=validateDnsServer(option.slice('--dns-server='.length));
  else throw Error('Unknown or duplicate option');
 }
 const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
 const report=await collectNetwork(port,{},server);
 report.quality=await collectQuality(report,{egress,httpPort:port,socksPort});
 if(samples!==undefined)report.series=await collectSeries(samples,port,socksPort);
 if(traceTools)report.traceTools=await inspectTraceTools();
 const pkg=buildNetworkPackage(report,manifest);
 const path=resolve(output);
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
 console.log('Private snapshot created: '+path+' (inspect and install in /plugins; do not share)');
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Network diagnostics failed');process.exitCode=1;});
