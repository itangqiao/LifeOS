import { localCatalogRemoval } from '../src/supervisor/catalog-removal-coordinator.ts';
const usage='Usage: node --experimental-strip-types scripts/plugin-catalog-removal.ts status | preview <id> | start <id> <token> --keep-data --confirm-target <id> | resume <planHash> --confirm-local-resume';
const hash=/^[a-f0-9]{64}$/;
async function main(){
 const [cmd,...args]=process.argv.slice(2);
 const coordinator=localCatalogRemoval();let result:unknown;
 if(cmd==='status'&&!args.length)result=await coordinator.status();
 else if(cmd==='preview'&&args.length===1)result=await coordinator.preview(args[0]);
 else if(cmd==='start'&&args.length===5&&hash.test(args[1])&&args[2]==='--keep-data'&&args[3]==='--confirm-target'&&args[4]===args[0])result=await coordinator.start(args[0],args[1],args[4]);
 else if(cmd==='resume'&&args.length===2&&hash.test(args[0])&&args[1]==='--confirm-local-resume')result=await coordinator.resume(args[0]);
 else throw Error(usage);
 console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
