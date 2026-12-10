import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { parseMonitorConfig,monitorArgs } from './monitor-config.ts';
import { runNetworkCli } from './run.ts';
async function main(){
 const [file,consent,...extra]=process.argv.slice(2);
 if(!file||consent!=='--confirm-network-probe'||extra.length)throw Error('Usage: monitor-cli.ts <config.json> --confirm-network-probe');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 let config;
 try{
  const stat=await handle.stat();if(!stat.isFile()||stat.size>8192)throw Error('Invalid config file');
  const buf=Buffer.alloc(8193);let offset=0;
  while(offset<buf.length){const {bytesRead}=await handle.read(buf,offset,buf.length-offset,offset);if(!bytesRead)break;offset+=bytesRead;}
  if(offset>8192)throw Error('Config too large');
  config=parseMonitorConfig(JSON.parse(buf.subarray(0,offset).toString('utf8')));
 }finally{await handle.close();}
 await runNetworkCli(monitorArgs(config));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Monitoring failed');process.exitCode=1;});
