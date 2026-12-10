import { lstat, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { LIMITS } from '../packages/plugin-sdk/src/package.ts';
async function main(){
  const [command,id,...args]=process.argv.slice(2);
  const manager=new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'));
  let result:unknown;
  if(command==='list'&&!id)result=await manager.list();
  else if(command==='status'&&!id)result=await manager.status();
  else if((command==='enable'||command==='disable')&&id&&args.length===1)result=await manager.setEnabled(id,command==='enable',args[0]);
  else if(command==='install'&&id&&!args.length){
    const st=await lstat(id);if(!st.isFile()||st.isSymbolicLink()||st.size>LIMITS.documentBytes)throw Error('invalid package file');
    result=await manager.install(await readFile(id));
  }else if(command==='plan'&&id&&!args.length)result=await manager.plan(id);
  else if(command==='uninstall'&&id&&(args.length===2||args.length===3)){
    const [token,mode,confirmation]=args;
    if(mode==='--keep-data'&&args.length===2)result=await manager.uninstall(id,{token,data:'keep'});
    else if(mode==='--purge-data'&&confirmation==='--confirm-purge='+id)result=await manager.uninstall(id,{token,data:'purge',confirmPurge:id});
    else throw Error('explicit data decision and second purge confirmation required');
  }else throw Error('Usage: plugin:install <file> | plugin:list | plugin:status | plugin:enable <id> <token> | plugin:disable <id> <token> | plugin:plan <id> | plugin:uninstall <id> <token> --keep-data OR --purge-data --confirm-purge=<id>');
  console.log(JSON.stringify(result,null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
