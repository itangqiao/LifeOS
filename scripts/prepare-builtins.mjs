// Build step only: no uploaded paths, manifest commands, shell, or discovery.
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['--experimental-strip-types','plugins/knowledge-reading/runtime/prepare.mjs'],{stdio:'inherit'});

import {lstat,mkdtemp,realpath,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {builtinUiDigest} from '../src/builtin-ui/stage.ts';
import {policy} from '../src/builtin-ui/policy.ts';

const parent=join(await realpath('.'),'dist','builtins',policy.id);
const target=join(parent,'ui');
const stage=await mkdtemp(join(parent,'.ui-'));
try{
  const candidate=join(stage,'ui');
  execFileSync(process.execPath,['plugins/knowledge-reading/build/ui.mjs',candidate],{stdio:'inherit'});
  await builtinUiDigest(candidate);
  try{await lstat(target);}
  catch(error){
    if(error.code!=='ENOENT')throw error;
    try{await rename(candidate,target);}
    catch(conflict){if(!['ENOTEMPTY','EEXIST'].includes(conflict.code))throw conflict;}
  }
  await builtinUiDigest(target);
}finally{await rm(stage,{recursive:true,force:true});}
