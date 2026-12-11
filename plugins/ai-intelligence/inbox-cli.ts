import { resolve,relative,isAbsolute,dirname,basename } from 'node:path';
import { realpath,lstat } from 'node:fs/promises';
import { readProductHistory } from './src/product-history.ts';
import { readMembershipHistory } from './src/membership-history.ts';
import { buildDailyDigest,requireDay } from './src/daily-digest.ts';
import { publishLocalInbox,readLocalInbox } from './src/local-inbox.ts';
async function canonical(path:string):Promise<string>{
 try{const s=await lstat(path);if(s.isSymbolicLink())throw Error('unsafe inbox path');return realpath(path);}
 catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;return resolve(await canonical(dirname(path)),basename(path));}
}
function separate(a:string,b:string){
 const outside=(x:string,y:string)=>{const r=relative(x,y);return r==='..'||r.startsWith('../')||isAbsolute(r);};
 return outside(a,b)&&outside(b,a);
}
async function main(){
 const [mode,...args]=process.argv.slice(2);
 if(mode==='list'&&args.length===1){console.log(JSON.stringify(await readLocalInbox(args[0]),null,2));return;}
 const [archive,inbox,day,confirm,...extra]=args;
 if(mode!=='publish'||!archive||!inbox||!day||confirm!=='--confirm-local-inbox'||(extra.length!==0&&(extra.length!==2||extra[0]!=='--membership-history'||!extra[1])))throw Error('Usage: inbox-cli.ts list <inbox> | publish <product-history> <inbox> <day> --confirm-local-inbox [--membership-history <dir>]');
 requireDay(day);
 const target=await canonical(resolve(inbox)),productRoot=await realpath(resolve(archive));
 if(!separate(target,productRoot)||extra[1]&&!separate(target,await realpath(resolve(extra[1]))))throw Error('inbox must be separate from observation archives');
 const digest=buildDailyDigest(day,await readProductHistory(archive),extra[1]?await readMembershipHistory(extra[1]):[]);
 console.log(JSON.stringify({day,...await publishLocalInbox(inbox,digest,true),truncated:digest.truncated},null,2));
}
main().catch(e=>{console.error(e instanceof Error?e.message:String(e));process.exitCode=1;});
