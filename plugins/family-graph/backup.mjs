import {createBackup,restoreBackup,BACKUP_LIMIT} from './src/backup.ts';
import {decodeFamily,encodeFamily} from './src/archive.ts';
import {readPrivate,writePrivateNew} from './src/private-files.ts';
async function main() {
  const [mode,input,output,...extra]=process.argv.slice(2);
  if(!input||extra.length||!['create','verify','restore'].includes(mode)||(mode==='verify'?!!output:!output)) throw Error('invalid command');
  if(mode==='create') {
    const family=decodeFamily(await readPrivate(input));
    await writePrivateNew(output,createBackup(family),BACKUP_LIMIT);
    console.log('Backup created.');
  } else {
    const verified=restoreBackup(await readPrivate(input,BACKUP_LIMIT));
    if(mode==='restore') await writePrivateNew(output,encodeFamily(verified.family));
    console.log(JSON.stringify({verified:true,createdAt:verified.createdAt,members:verified.family.people.length,links:verified.family.links.length}));
  }
}
main().catch(()=>{console.error('Usage: backup.mjs create <archive> <new-backup> | verify <backup> | restore <backup> <new-archive>. Invalid input, checksum or existing destination.');process.exitCode=1;});
