import { writeFile,mkdir } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { isIP } from 'node:net';
import { captureRouteEvidence } from './reverse-evidence.ts';
import { TRACE_TOOLS,type TraceTool } from './trace-tools.ts';
import { validateTraceTarget } from './public-ip.ts';
async function main(){
 const [output,consent,tool,source,target,...extra]=process.argv.slice(2);
 if(!output?.endsWith('.route-evidence.json')||consent!=='--confirm-network-probe'||!TRACE_TOOLS.includes(tool as TraceTool)||!source||!target||extra.length)
  throw Error('Usage: node --experimental-strip-types plugins/network-diagnostics/src/route-evidence-cli.ts <output.route-evidence.json> --confirm-network-probe <mtr|nexttrace> <declared-source-IP> <authorized-target-IP>');
 const family=isIP(target);if(family!==4&&family!==6)throw Error('Invalid target');
 validateTraceTarget(source,family);validateTraceTarget(target,family);
 const evidence=await captureRouteEvidence(tool as TraceTool,source,target,family);
 const path=resolve(output);await mkdir(dirname(path),{recursive:true,mode:0o700});
 await writeFile(path,JSON.stringify(evidence),{flag:'wx',mode:0o600});
 console.log('Private route evidence created; transfer only through a trusted channel.');
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Route evidence failed');process.exitCode=1;});
