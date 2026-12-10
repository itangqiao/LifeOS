import { NextRequest,NextResponse } from 'next/server';
import { readUnifiedCatalog } from '@/src/supervisor/unified-catalog';
import { checkLocalRequest,RequestError } from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);return json(await readUnifiedCatalog());}
 catch(e){if(e instanceof RequestError)return json({error:e.message},e.status);console.error('Unified plugin catalog failed',e);return json({error:'插件目录暂不可读取，请核查注册表、依赖关系或遗留锁。'},503);}
}
