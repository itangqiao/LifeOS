import { lstat, readFile, writeFile } from 'node:fs/promises';
import { decodePackage, packDirectory, LIMITS } from '../packages/plugin-sdk/src/package.ts';
async function main(){
  const [mode,source,target,...extra]=process.argv.slice(2);
  if(extra.length||!source)throw new Error('Usage: plugin:pack <directory> <output> or plugin:inspect <file>');
  if(mode==='pack'&&target){
    const p=await packDirectory(source);
    const bytes=Buffer.from(JSON.stringify(p));
    if(bytes.length>LIMITS.documentBytes)throw new Error('package document too large');
    await writeFile(target,bytes,{flag:'wx',mode:0o600});
    console.log('Packed '+p.manifest.id+'@'+p.manifest.version+' ('+p.files.length+' files)');
  }else if(mode==='inspect'&&!target){
    const st=await lstat(source);if(!st.isFile()||st.size>LIMITS.documentBytes)throw new Error('invalid package file');
    const p=decodePackage(await readFile(source));
    console.log(JSON.stringify({manifest:p.manifest,files:p.files.map(({content,...meta})=>meta)},null,2));
  }else throw new Error('invalid arguments');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
