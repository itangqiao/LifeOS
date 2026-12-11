import { lstat,readFile } from 'node:fs/promises';
import { localManagedTools } from '../src/supervisor/managed-tools.ts';
async function read(path:string){
 const s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>65536)throw Error('invalid local operator input');
 return JSON.parse(await readFile(path,'utf8'));
}
async function main(){
 const [cmd,...args]=process.argv.slice(2),m=localManagedTools();let result:unknown;
 if(cmd==='list'&&!args.length)result=await m.list();
 else if(cmd==='install'&&args.length===3&&args[2]==='--confirm-local-install')result=await m.install(await read(args[0]),await read(args[1]));
 else if((cmd==='enable'||cmd==='disable')&&args.length===2)result=await m.setEnabled(args[0],cmd==='enable',args[1]);
 else if(cmd==='request-drain'&&args.length===3&&args[2]==='--confirm-local-drain')result=await m.requestDrain(args[0],args[1]);
 else if(cmd==='drain-status'&&args.length===1)result=await m.drainStatus(args[0]);
 else if(cmd==='finish-drain'&&args.length===3&&args[2]==='--confirm-local-drain')result=await m.finishDrain(args[0],args[1]);
 else if(cmd==='start-service'&&args.length===3&&args[2]==='--confirm-local-start')result=await m.startService(args[0],args[1]);
 else if(cmd==='run'&&args.length===2&&args[1]==='--confirm-local-run'){const r=await m.run(args[0]);result=r;if(r.exitCode!==0)process.exitCode=1;}
 else if(cmd==='uninstall'&&args.length===3&&args[2]==='--confirm-local-uninstall')result=await m.uninstall(args[0],args[1]);
 else throw Error('Usage: plugin:managed list | install <manifest> <approval> --confirm-local-install | enable/disable <id> <token> | request-drain <id> <token> --confirm-local-drain | drain-status <id> | finish-drain <id> <token> --confirm-local-drain | start-service <id> <token> --confirm-local-start | run <id> --confirm-local-run | uninstall <id> <token> --confirm-local-uninstall');
 console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
