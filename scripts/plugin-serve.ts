import { resolve } from 'node:path';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { createStaticOrigin, STATIC_PORT, STATIC_ORIGIN } from '../src/supervisor/static-origin.ts';
const manager=new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'));
const server=createStaticOrigin(manager);
server.on('error',e=>{console.error('Static origin failed:',e.message);process.exitCode=1;});
server.listen(STATIC_PORT,'127.0.0.1',()=>console.log('LifeOS static origin: '+STATIC_ORIGIN));
for(const signal of ['SIGINT','SIGTERM'] as const)process.on(signal,()=>server.close());
