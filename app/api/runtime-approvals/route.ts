import { NextRequest,NextResponse } from 'next/server';
import { readApprovalSnapshot } from '@/src/supervisor/approval-query';
import { checkLocalRequest,RequestError } from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{checkLocalRequest(req.headers,false);return json(await readApprovalSnapshot());}
 catch(e){if(e instanceof RequestError)return json({error:e.message},e.status);console.error('Approval query failed',e);return json({error:'审批记录暂不可读取，请检查本机审批目录。'},503);}
}
