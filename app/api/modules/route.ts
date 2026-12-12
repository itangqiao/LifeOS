import { NextRequest, NextResponse } from 'next/server';
import { catalog } from '@/src/modules/catalog';
import { ModuleError, type Request } from '@/src/modules/engine';
import { readState, mutate, plan } from '@/src/modules/persistence/planning-state-file';
import { isLocalMutationOrigin } from '@/src/server/http/local-origin';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const error=(e:unknown)=>NextResponse.json({error:e instanceof ModuleError?e.message:'操作失败，请检查服务日志'}, {status:e instanceof ModuleError?e.code:500});
export async function GET(req:NextRequest){try{const id=req.nextUrl.searchParams.get('plan');return NextResponse.json(id?await plan(id):{catalog,state:await readState()});}catch(e){return error(e);}}
export async function POST(req:NextRequest){try{
  // Local-only prototype. Origin checks supplement loopback binding, not authentication.
  if(!isLocalMutationOrigin(req.headers.get('origin'),req.headers.get('host')))return NextResponse.json({error:'拒绝跨来源操作'},{status:403});
  if(!req.headers.get('content-type')?.includes('application/json'))return NextResponse.json({error:'需要 JSON 请求'},{status:415});
  let r:Request;try{r=await req.json() as Request;}catch{return NextResponse.json({error:'JSON 无效'},{status:400});}
  if(!r||typeof r.id!=='string'||!Number.isSafeInteger(r.revision))throw new ModuleError('请求参数不正确');
  return NextResponse.json({state:await mutate(r)});
}catch(e){return error(e);}}
