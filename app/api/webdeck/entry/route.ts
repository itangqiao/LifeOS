import {resolve} from 'node:path';
import {NextRequest,NextResponse} from 'next/server';
import {FilesystemSupervisor} from '@/src/supervisor/filesystem';
import {checkLocalRequest,RequestError} from '@/src/supervisor/web-policy';
import {webdeckEnabled,webdeckOrigin,webdeckEmbedParent} from '@/src/modules/webdeck-entry';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){try{
 checkLocalRequest(req.headers,false);
 const snapshot=await new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??resolve('.lifeos/plugin-store'),undefined,undefined,500).status();
 if(!webdeckEnabled(snapshot))return reply({error:'插件未有效启用'},403);
 if(process.env.LIFEOS_WEBDECK_NATIVE==='1'){
  const parent=webdeckOrigin(process.env.LIFEOS_HTTPS_ORIGIN);
  return reply({origin:null,parent,mode:parent?'native-host':'configuration-required'});
 }
 const origin=webdeckOrigin(process.env.LIFEOS_WEBDECK_ORIGIN);
 const parent=webdeckEmbedParent(origin,process.env.LIFEOS_WEBDECK_PARENT_ORIGIN);
 return reply({origin:parent?origin:null,parent,mode:parent?'https-embed':'configuration-required'});
}catch(e){return reply({error:'网页收藏入口不可用'},e instanceof RequestError?e.status:503);}}
