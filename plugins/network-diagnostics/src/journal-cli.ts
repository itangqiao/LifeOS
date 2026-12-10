import { resolve } from 'node:path';
import { readHistory,validateProfile } from './history.ts';
import { replayJournal } from './monitor-journal.ts';
async function main(){
 const [profile,option,...extra]=process.argv.slice(2);
 if(!profile||extra.length||(option!==undefined&&!option.startsWith('--since=')))throw Error('Usage: journal-cli.ts <profile> [--since=<UTC ISO timestamp>]');
 validateProfile(profile);
 const {snapshots,skipped}=await readHistory(resolve('.lifeos/network-history'),profile);
 const events=replayJournal(snapshots,profile,option?.slice('--since='.length));
 console.log(JSON.stringify({type:'lifeos.network.journal',profile,snapshots:snapshots.length,skipped,events}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Journal read failed');process.exitCode=1;});
