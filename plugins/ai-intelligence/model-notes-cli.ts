import { resolve,dirname } from 'node:path';
import { mkdir,writeFile,link,rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { collectModelNotes } from './src/model-notes.ts';
import { renderModelNotesReport } from './src/model-notes-report.ts';
async function main(){
 const [output,...extra]=process.argv.slice(2);
 if(!output||!output.endsWith('.html')||extra.length)throw Error('Usage: node --experimental-strip-types plugins/ai-intelligence/model-notes-cli.ts <new-report.html>');
 const result=await collectModelNotes();
 if(!result.ok)throw Error(result.error+'; no new report generated');
 const path=resolve(output),dir=dirname(path);await mkdir(dir,{recursive:true,mode:0o700});
 const temp=resolve(dir,'.model-notes-'+randomUUID()+'.tmp');
 try{await writeFile(temp,renderModelNotesReport(result.value),{flag:'wx',mode:0o600});await link(temp,path);}finally{await rm(temp,{force:true});}
 console.log(JSON.stringify({path,checkedAt:result.value.checkedAt,latestRelevantDate:result.value.latestRelevantDate,count:result.value.items.length,truncated:result.value.truncated},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
