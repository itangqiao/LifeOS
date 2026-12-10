import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { refreshIntelligence } from '../plugins/ai-intelligence/src/refresh.ts';
async function main(){
 if(process.argv.slice(2).join(' ')!=='--confirm-local-refresh')throw Error('Usage: pnpm ai:intelligence:refresh --confirm-local-refresh');
 const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
 const manager=new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'));
 console.log(JSON.stringify(await refreshIntelligence(manager,manifest),null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
