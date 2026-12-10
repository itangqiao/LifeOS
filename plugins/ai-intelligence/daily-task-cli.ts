import { runDailyTask } from './src/daily-task.ts';
async function main(){
 const [root,confirm,...extra]=process.argv.slice(2);
 if(!root||root.startsWith('--')||confirm!=='--confirm-local-collection'||extra.length)throw Error('Usage: daily-task-cli.ts <private-task-root> --confirm-local-collection');
 const result=await runDailyTask({root,confirmed:true,onProgress:e=>console.error(JSON.stringify({type:'progress',...e}))});
 console.log(JSON.stringify(result,null,2));
 if(result.status==='unavailable')process.exitCode=2;
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
