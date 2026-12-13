import {policy} from '../../builtin-ui/policy.ts';
import {checkLocalRequest,readBoundedBody,RequestError} from '../../supervisor/web-policy.ts';

export const repairAction='repair-builtin-ui';
const invalid=()=>new RequestError(400,'修复参数无效');
function decision(input:unknown){
  if(!input||typeof input!=='object'||Array.isArray(input))throw invalid();
  const row=input as Record<string,unknown>;
  if(Object.keys(row).length!==2||!Object.hasOwn(row,'id')||!Object.hasOwn(row,'activationRevision')||
     row.id!==policy.id||typeof row.activationRevision!=='string'||! /^[a-f0-9]{64}$/.test(row.activationRevision))
    throw invalid();
  return {id:policy.id,activationRevision:row.activationRevision};
}

// Return null for unrelated plugin actions. No request-supplied callback or path.
export async function repairDecision(req:Request){
  const query=new URL(req.url).searchParams;
  if(!query.getAll('action').includes(repairAction))return null;
  const write=req.method==='POST';
  if(!write&&req.method!=='GET')throw new RequestError(405,'不支持该操作');
  checkLocalRequest(req.headers,write);
  if(req.headers.get('sec-fetch-site')!=='same-origin')throw new RequestError(403,'请从本机应用页面访问');
  if(query.getAll('action').length!==1||query.size!==(write?1:3))throw invalid();
  if(!write)return decision({id:query.get('id'),activationRevision:query.get('activationRevision')});
  const bytes=await readBoundedBody(req,1024,'application/json');
  let body:unknown;
  try{body=JSON.parse(bytes.toString('utf8'));}catch{throw invalid();}
  return decision(body);
}
