import { NextRequest,NextResponse } from 'next/server';
import { readRunSnapshot } from '@/src/supervisor/run-query';
import { checkLocalRequest,RequestError } from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);return json(await readRunSnapshot());}
 catch(e){if(e instanceof RequestError)return json({error:e.message},e.status);console.error('Run receipt query failed',e);return json({error:'运行记录暂不可读取，请检查本机收据。'},503);}
}
