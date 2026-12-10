import { readFile } from 'node:fs/promises';
import { validateManifestSet } from '../packages/plugin-sdk/src/index.ts';
async function main(){
  const paths=process.argv.slice(2);
  if(!paths.length)throw new Error('Usage: pnpm plugin:validate <manifest.json> [other manifests...]');
  const inputs=await Promise.all(paths.map(async path=>{
    try{return JSON.parse(await readFile(path,'utf8')) as unknown;}
    catch(e){throw new Error(path+': '+(e instanceof Error?e.message:String(e)));}
  }));
  const manifests=validateManifestSet(inputs);
  for(const m of manifests)console.log('OK '+m.id+'@'+m.version+' ('+m.kind+')');
  console.log('Manifest validation only; no plugin was installed or executed.');
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
