import { lstat,readFile } from 'node:fs/promises';
import { runLocalOffline } from '../src/supervisor/oci-adapter.ts';
async function read(path:string){
 const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>65536)throw Error('invalid local operator input');
 return JSON.parse(await readFile(path,'utf8'));
}
async function main(){
 const [manifest,approval,confirm,...rest]=process.argv.slice(2);
 if(!manifest||!approval||confirm!=='--confirm-local-experiment'||rest.length)throw Error('Usage: plugin:runtime-experiment <local-manifest.json> <operator-approval.json> --confirm-local-experiment');
 const result=await runLocalOffline(await read(manifest),await read(approval));
 console.log(JSON.stringify(result,null,2));if(result.exitCode!==0)process.exitCode=1;
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
