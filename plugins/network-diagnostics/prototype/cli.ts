import { startPrototype } from './server.ts';
if(process.argv.length!==3||process.argv[2]!=='--preview-only'){console.error('Usage: prototype/cli.ts --preview-only');process.exitCode=1;}
else{
 const server=await startPrototype();console.log('Local offline preview: '+server.origin);
 for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>{void server.close().catch(()=>{process.exitCode=1;});});
}
