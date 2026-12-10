import {encryptBackup,decryptBackup,ENCRYPTED_LIMIT} from './src/encrypted-backup.ts';
import {decodeFamily,encodeFamily} from './src/archive.ts';
import {readPrivate,writePrivateNew} from './src/private-files.ts';
// Read only bounded stdin. No password argv, environment variable or logging.
// A terminal must use an external no-echo prompt and pipe the result.
async function secretInput() {
  if(process.stdin.isTTY) throw Error('pipe passphrase from a no-echo prompt');
  const storage=Buffer.alloc(1026);
  let length=0;
  try {
    for await(const chunk of process.stdin) {
      try {
        if(length+chunk.length>storage.length) throw Error('passphrase too large');
        chunk.copy(storage,length);length+=chunk.length;
      } finally {chunk.fill(0);}
    }
    if(length&&storage[length-1]===10){length--;if(length&&storage[length-1]===13)length--;}
    if(length<16||length>1024||storage.subarray(0,length).includes(0)||storage.subarray(0,length).includes(10)||storage.subarray(0,length).includes(13)) throw Error('invalid passphrase');
    return Buffer.from(storage.subarray(0,length));
  } finally {storage.fill(0);}
}
async function main() {
  const [mode,input,output,...extra]=process.argv.slice(2);
  if(!input||extra.length||!['create','verify','restore'].includes(mode)||(mode==='verify'?!!output:!output)) throw Error('invalid command');
  const secret=await secretInput();
  try {
    if(mode==='create') {
      const family=decodeFamily(await readPrivate(input));
      await writePrivateNew(output,encryptBackup(family,secret),ENCRYPTED_LIMIT);
      console.log('Encrypted backup created.');
    } else {
      const verified=decryptBackup(await readPrivate(input,ENCRYPTED_LIMIT),secret);
      if(mode==='restore') await writePrivateNew(output,encodeFamily(verified.family));
      console.log(JSON.stringify({verified:true,createdAt:verified.createdAt,members:verified.family.people.length,links:verified.family.links.length}));
    }
  } finally {secret.fill(0);}
}
main().catch(()=>{console.error('Encrypted backup failed. Check command, passphrase, input integrity and exclusive output path.');process.exitCode=1;});
