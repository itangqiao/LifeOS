import { runDailyTask,replayTaskInbox } from './src/daily-task.ts';
async function main(){
 const args=process.argv.slice(2);
 if(args[0]==='replay-inbox'){
  const [,root,day,confirm,...extra]=args;
  if(!root||root.startsWith('--')||!day||confirm!=='--confirm-local-inbox'||extra.length)throw Error('Usage: daily-task-cli.ts replay-inbox <private-task-root> <YYYY-MM-DD> --confirm-local-inbox');
  const result=await replayTaskInbox({root,day,confirmed:true});
  console.log(JSON.stringify(result,null,2));if(result.status==='failed')process.exitCode=3;return;
 }
 const [root,confirm,...extra]=args;
 if(!root||root.startsWith('--')||confirm!=='--confirm-local-collection'||(extra.length!==0&&(extra.length!==1||extra[0]!=='--confirm-local-inbox')))throw Error('Usage: daily-task-cli.ts <private-task-root> --confirm-local-collection [--confirm-local-inbox]');
 const result=await runDailyTask({root,confirmed:true,publishInbox:extra.length===1,onProgress:e=>console.error(JSON.stringify({type:'progress',...e}))});
 console.log(JSON.stringify(result,null,2));
 if(result.inbox?.some(r=>r.status==='failed'))process.exitCode=3;
 else if(result.status==='unavailable')process.exitCode=2;
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
