import {NextRequest,NextResponse} from 'next/server';
import {resolve} from 'node:path';
import {checkLocalRequest,readBoundedBody,RequestError} from '@/src/supervisor/web-policy';
import {readDelivery,saveDelivery,fetchDeliveryGithub,DeliveryInvalid,DeliveryConflict} from '@/src/supervisor/plugin-delivery';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const root=()=>resolve(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store');
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function fail(e:unknown){if(e instanceof RequestError)return json({error:e.message},e.status);if(e instanceof DeliveryInvalid)return json({error:e.message},400);if(e instanceof DeliveryConflict)return json({error:e.message},409);return json({error:'交付数据暂不可用，请检查本机记录或 GitHub 连通性。'},503);}
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);const p=req.nextUrl.searchParams;if(!p.size)return json(await readDelivery(root()));
 const pr=p.get('pr');if(p.size!==1||!pr||!/^\d{1,7}$/.test(pr))throw new DeliveryInvalid('需要准确 PR 编号');
 return json(await fetchDeliveryGithub(Number(pr)));}catch(e){return fail(e);}
}
export async function POST(req:NextRequest){
 try{checkLocalRequest(req.headers,true);if(req.nextUrl.searchParams.size)throw new DeliveryInvalid('参数无效');
 const bytes=await readBoundedBody(req,16384,'application/json');let raw;try{raw=JSON.parse(bytes.toString('utf8'));}catch{throw new DeliveryInvalid('JSON 无效');}
 return json(await saveDelivery(root(),raw));}catch(e){return fail(e);}
}
