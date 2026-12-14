import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,mkdir,open,realpath,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {policy} from './policy.ts';

export async function verified(dir:string,asset:Readonly<{name:string;bytes:number;integrity:string}>,privateCopy:boolean){
  const folder=await lstat(dir);
  if(!folder.isDirectory()||await realpath(dir)!==dir||
    (privateCopy&&(folder.uid!==process.getuid!()||(folder.mode&0o077))))throw Error('Invalid UI directory');
  const f=await open(join(dir,asset.name),constants.O_NOFOLLOW|constants.O_NONBLOCK|constants.O_RDONLY);
  try{
    const stat=await f.stat();
    if(!stat.isFile()||stat.nlink!==1||stat.size!==asset.bytes||
      (privateCopy&&(stat.uid!==process.getuid!()||(stat.mode&0o077))))throw Error('Invalid UI asset');
    const bytes=Buffer.alloc(asset.bytes);
    if((await f.read(bytes,0,bytes.length,0)).bytesRead!==asset.bytes||
      'sha384-'+createHash('sha384').update(bytes).digest('base64')!==asset.integrity)
      throw Error('Untrusted UI asset');
    return bytes;
  }finally{await f.close();}
}

// Only from the built-in install transaction, before publication. No caller-supplied metadata.
export async function stageBuiltinUi(releaseUiDirectory:string,stagedInstallation:string){
  const dir=join(stagedInstallation,'ui');
  await mkdir(dir,{mode:0o700});
  for(const asset of [policy.style,policy.script]){
    const bytes=await verified(releaseUiDirectory,asset,false);
    await writeFile(join(dir,asset.name),bytes,{mode:0o600,flag:'wx'});
  }
}


// Bind the preview to both reviewed digests. No metadata from the release is trusted.
export async function builtinUiDigest(releaseUiDirectory:string){
  for(const asset of [policy.style,policy.script])await verified(releaseUiDirectory,asset,false);
  return createHash('sha256').update(JSON.stringify(policy)).digest('hex');
}
