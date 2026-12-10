import {open,mkdir,link,unlink} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,resolve,basename,join} from 'node:path';
import {randomUUID} from 'node:crypto';
const LIMIT=128*1024;
/** Trusted local directory; final input symlink and oversized files rejected. */
export async function readPrivate(path:string,limit=LIMIT):Promise<Buffer> {
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const stat=await f.stat();
    if(!stat.isFile()||stat.size>limit) throw Error('invalid private input');
    const buffer=Buffer.alloc(limit+1);
    let total=0;
    while(total<buffer.length) {
      const {bytesRead}=await f.read(buffer,total,buffer.length-total,null);
      if(!bytesRead) break;
      total+=bytesRead;
    }
    if(total>limit) throw Error('private input too large');
    return buffer.subarray(0,total);
  } finally {await f.close();}
}
/** Publish a complete new file without replacing an existing destination.
 * Same-directory hard link is exclusive; original/archive remains untouched. */
export async function writePrivateNew(output:string,bytes:Buffer,limit=LIMIT):Promise<void> {
  if(bytes.length>limit) throw Error('private output too large');
  const target=resolve(output),dir=dirname(target);
  await mkdir(dir,{recursive:true,mode:0o700});
  const temp=join(dir,'.'+basename(target)+'.'+randomUUID()+'.tmp');
  const f=await open(temp,'wx',0o600);
  try {
    try {await f.writeFile(bytes);await f.sync();} finally {await f.close();}
    await link(temp,target);
  } finally {await unlink(temp);}
}
