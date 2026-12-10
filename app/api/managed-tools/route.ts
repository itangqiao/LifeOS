import { NextRequest,NextResponse } from 'next/server';
import { readManagedSnapshot } from '@/src/supervisor/managed-query';
import { checkLocalRequest,RequestError } from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);return json(await readManagedSnapshot());}
 catch(e){if(e instanceof RequestError)return json({error:e.message},e.status);console.error('Managed query failed',e);return json({error:'动态工具记录暂不可读取'},503);}
}
