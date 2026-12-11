import { NextRequest,NextResponse } from 'next/server';
import { localCatalogRemoval } from '@/src/supervisor/catalog-removal-coordinator';
import { checkLocalRequest,RequestError } from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:NextRequest){
 try{
  checkLocalRequest(req.headers,false);
  const observed=await localCatalogRemoval().status();
  // The local CLI alone exposes the recovery token. Web only displays
  // advisory progress, never a token, raw journal, root path or write action.
  const {state,outerLocked,journalLocked,advisory}=observed;
  if(state==='pending'&&'steps' in observed)return json({state,outerLocked,journalLocked,advisory,
   operationId:observed.operationId,target:observed.target,checkpointed:observed.checkpointed,total:observed.total,steps:observed.steps,data:observed.data});
  return json({state,outerLocked,journalLocked,advisory});
 }catch(e){
  if(e instanceof RequestError)return json({error:e.message},e.status);
  return json({error:'事务状态暂不可读取，请在本机核查日志与遗留锁。'},503);
 }
}
