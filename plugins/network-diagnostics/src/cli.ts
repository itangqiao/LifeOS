import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { collectNetwork,validateProxyPort,validateDnsServer } from './diagnostics.ts';
import { buildNetworkPackage } from './report.ts';
import { collectQuality } from './curl-evidence.ts';
async function main(){
 const [output,consent,...options]=process.argv.slice(2);
 if(!output||!output.endsWith('.lifeos-plugin')||consent!=='--confirm-network-probe'||options.length>4)
  throw Error('Usage: node --experimental-strip-types plugins/network-diagnostics/src/cli.ts <output.lifeos-plugin> --confirm-network-probe [--proxy-port=7890] [--dns-server=1.1.1.1] [--socks-port=7891] [--egress]');
 let port:number|undefined,server:string|undefined,socksPort:number|undefined,egress=false;
 for(const option of options){
  if(/^--proxy-port=[0-9]{1,5}$/.test(option)&&port===undefined)port=validateProxyPort(Number(option.split('=')[1]));
  else if(/^--socks-port=[0-9]{1,5}$/.test(option)&&socksPort===undefined)socksPort=validateProxyPort(Number(option.split('=')[1]));
  else if(option==='--egress'&&!egress)egress=true;
  else if(option.startsWith('--dns-server=')&&server===undefined)server=validateDnsServer(option.slice('--dns-server='.length));
  else throw Error('Unknown or duplicate option');
 }
 const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
 const report=await collectNetwork(port,{},server);
 report.quality=await collectQuality(report,{egress,httpPort:port,socksPort});
 const pkg=buildNetworkPackage(report,manifest);
 const path=resolve(output);
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
 console.log('Private snapshot created: '+path+' (inspect and install in /plugins; do not share)');
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Network diagnostics failed');process.exitCode=1;});
