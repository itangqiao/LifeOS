import { readFile,lstat,mkdir,writeFile } from 'node:fs/promises';
import { resolve,dirname } from 'node:path';
import { collectMembership,compareMembership,readMembershipSnapshot } from './src/membership.ts';
async function main(){
 const [out,...rest]=process.argv.slice(2);
 if(!out||!out.endsWith('.json')||(rest.length!==0&&(rest.length!==2||rest[0]!=='--previous'||!rest[1])))throw Error('Usage: node --experimental-strip-types plugins/ai-intelligence/membership-cli.ts <output.json> [--previous <snapshot.json>]');
 const previous=rest.length?await (async()=>{
  const st=await lstat(rest[1]);if(!st.isFile()||st.isSymbolicLink()||st.size>1024*1024)throw Error('unsafe previous snapshot');
  return readMembershipSnapshot(JSON.parse(await readFile(rest[1],'utf8')));
 })():undefined;
 const snapshot=await collectMembership();
 if(!snapshot.sources.some(s=>s.status==='ok'))throw Error('all membership sources failed; no snapshot created');
 const output=resolve(out);await mkdir(dirname(output),{recursive:true,mode:0o700});
 await writeFile(output,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify({output,checkedAt:snapshot.checkedAt,sources:snapshot.sources.map(s=>({id:s.id,status:s.status,...(s.status==='error'?{error:s.error}:{count:s.evidence.length,truncated:s.truncated})})),changes:compareMembership(previous,snapshot)},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
