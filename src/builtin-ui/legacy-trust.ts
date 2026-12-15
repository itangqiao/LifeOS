import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,open,readdir,realpath} from 'node:fs/promises';
import {basename,join,resolve} from 'node:path';
import {decodePackage} from '../../packages/plugin-sdk/src/package.ts';
import {builtinPipe,openReadingRuntime} from '../supervisor/builtin-pipe.mjs';
import {readingPackage} from '../supervisor/builtin-registration.ts';
import {policy} from './policy.ts';
import {stageBuiltinUi,verified} from './stage.ts';

const key=createHash('sha256').update(builtinPipe.id).digest('hex');
async function privateDir(path:string){
  const s=await lstat(path);
  if(!s.isDirectory()||s.uid!==process.getuid?.()||(s.mode&0o077)||await realpath(path)!==path)
    throw Error('Invalid private installation directory');
}

async function exactFile(path:string,expected:Buffer){
  const f=await open(path,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW);
  try{
    const s=await f.stat();
    if(!s.isFile()||s.nlink!==1||s.uid!==process.getuid?.()||(s.mode&0o077)||s.size!==expected.length)
      throw Error('Invalid installation file');
    const actual=Buffer.alloc(expected.length);
    if((await f.read(actual,0,actual.length,0)).bytesRead!==actual.length||!actual.equals(expected))
      throw Error('Installation differs from the reviewed release');
  }finally{await f.close();}
}

// Read-only probes are advisory. Before staging, the caller must hold the
// catalog lock and supply the canonical path and authoritative revision.
// A matching marker alone is never proof of origin.
export async function verifyLegacyInstallation(installed:string,revision:string){
  if(basename(installed)!==key||policy.id!==builtinPipe.id||policy.version!==builtinPipe.version)
    throw Error('Unexpected installation identity');
  await privateDir(installed);
  const {manifest,files}=decodePackage((await readingPackage()).bytes);
  if(files.length!==1||files[0].path!=='dist/index.html')throw Error('Unexpected legacy marker');
  const [installation,stateVersion]=revision.split(':');
  const expected={manifest,installation,desiredEnabled:true,stateVersion};
  await exactFile(join(installed,'receipt.json'),Buffer.from(JSON.stringify(expected,null,2)+'\n'));
  const payload=join(installed,'payload');
  await privateDir(payload);
  await privateDir(join(payload,'dist'));
  if((await readdir(payload)).join('/')!=='dist'||(await readdir(join(payload,'dist'))).join('/')!=='index.html')
    throw Error('Unexpected legacy payload');
  await exactFile(join(payload,'dist','index.html'),Buffer.from(files[0].content,'base64'));
  // The supervisor binds registration to the installation UUID, validates
  // revision syntax and checks every worker file. No process is launched.
  await openReadingRuntime(join(installed,'runtime'),revision);
}

// Host-reviewed first-party code only. Never derive script URLs or hashes from an upload.
const previous = Object.freeze({
  script:Object.freeze({name:policy.script.name, bytes:717085,
    integrity:'sha384-QCa2EjaMT+S4Xsxkr5nH9SEL06kuaMJkb/zDI2rITbg8FKUjEOMewmEzUEIAeFq+'}),
  style:Object.freeze({name:policy.style.name, bytes:3748,
    integrity:'sha384-Tw09cHhoXeJFA0a8h4h/ZyyYewkThBlMYXo+9IXokPB1/zE251ksqRSLAtQNGktF'}),
});

// Host-reviewed first-party code only. Never derive script URLs or hashes from an upload.
const intermediate = Object.freeze({
  script:Object.freeze({name:policy.script.name, bytes:720987,
    integrity:'sha384-ZHOSWcZ31kj7tA9dDrpM7dDVobmGQ+AxwiGIOZyPvyd6xsxxCMPRhVjFmedRZ62K'}),
  style:Object.freeze({name:policy.style.name, bytes:4693,
    integrity:'sha384-xb9AoXY8kB7+0lgSBRrl7O56S8R9W3bjTlnhF0cwWkCFfbvG8Hbee1FTbyx2de/3'}),
});

// Keep the prior pair at its original path for a host rollback. Never serve it to the new host.
export async function uiTarget(installed:string){
  const original=join(installed,'ui'),upgrade=join(installed,'ui-v3');
  const entries=await readdir(installed);
  const check=async(dir:string,pins:typeof policy|typeof previous|typeof intermediate)=>{
    await privateDir(dir);
    if((await readdir(dir)).sort().join('/')!=='ui.css/ui.js')throw Error('Unexpected UI contents');
    const style=await verified(dir,pins.style,true);
    const script=await verified(dir,pins.script,true);
    return {style,script};
  };
  const sidebar=join(installed,'ui-sidebar');
  if(!entries.includes('ui')){
    if(entries.includes('ui-v3')||entries.includes('ui-sidebar'))throw Error('Missing prior UI');
    return {path:original,ready:false as const};
  }
  if(entries.includes('ui-v3')){
    // Only the original -> intermediate migration can create this pair.
    await check(original,previous);
    await check(upgrade,intermediate);
  }else{
    if(!entries.includes('ui-sidebar')){
      try{return {path:original,ready:true as const,assets:await check(original,policy)};}
      catch{/* Require one complete, reviewed predecessor pair below. */}
    }
    try{await check(original,intermediate);}
    catch{await check(original,previous);}
  }
  if(!entries.includes('ui-sidebar'))return {path:sidebar,ready:false as const};
  return {path:sidebar,ready:true as const,assets:await check(sidebar,policy)};
}

export async function stageLegacyUi(installed:string,revision:string,staged:string){
  await verifyLegacyInstallation(installed,revision);
  const target=await uiTarget(installed).catch(()=>{throw Error('Existing UI failed validation');});
  if(target.ready)throw Error('Existing UI cannot be replaced');
  await privateDir(staged);
  if((await readdir(staged)).length)throw Error('Expected empty UI stage');
  await stageBuiltinUi(resolve('dist','builtins',builtinPipe.id,'ui'),staged);
  for(const asset of [policy.style,policy.script])await verified(join(staged,'ui'),asset,true);
}
