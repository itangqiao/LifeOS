import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { collectNetwork,validateProxyPort } from './diagnostics.ts';
import { buildNetworkPackage } from './report.ts';
async function main(){
 const [output,consent,...options]=process.argv.slice(2);
 if(!output||!output.endsWith('.lifeos-plugin')||consent!=='--confirm-network-probe'||options.length>1||
  (options[0]&&!/^--proxy-port=[0-9]{1,5}$/.test(options[0])))
  throw Error('Usage: node --experimental-strip-types plugins/network-diagnostics/src/cli.ts <output.lifeos-plugin> --confirm-network-probe [--proxy-port=7890]');
 const port=options[0]?validateProxyPort(Number(options[0].split('=')[1])):undefined;
 const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
 const report=await collectNetwork(port),pkg=buildNetworkPackage(report,manifest);
 const path=resolve(output);
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
 console.log('Private snapshot created: '+path+' (inspect and install in /plugins; do not share)');
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Network diagnostics failed');process.exitCode=1;});
