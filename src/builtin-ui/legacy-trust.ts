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

export async function stageLegacyUi(installed:string,revision:string,staged:string){
  await verifyLegacyInstallation(installed,revision);
  try{
    await lstat(join(installed,'ui'));
    throw Error('Existing UI cannot be replaced');
  }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  await privateDir(staged);
  if((await readdir(staged)).length)throw Error('Expected empty UI stage');
  await stageBuiltinUi(resolve('dist','builtins',builtinPipe.id,'ui'),staged);
  for(const asset of [policy.style,policy.script])await verified(join(staged,'ui'),asset,true);
}
