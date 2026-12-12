import { isLocalMutationOrigin } from '../server/http/local-origin.ts';
export class RequestError extends Error {
  status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
export function checkLocalRequest(headers:Headers,mutation:boolean){
  const host=headers.get('host');
  if(!host||!isLocalMutationOrigin('http://'+host,host))throw new RequestError(403,'仅允许本机回环访问');
  if(headers.get('sec-fetch-site')==='cross-site')throw new RequestError(403,'拒绝跨来源请求');
  if(mutation&&!isLocalMutationOrigin(headers.get('origin'),host))throw new RequestError(403,'拒绝跨来源操作');
}
export async function readBoundedBody(request:Request,limit:number,mediaType:string):Promise<Buffer>{
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!==mediaType)throw new RequestError(415,'请求内容类型不支持');
  const declared=request.headers.get('content-length');
  if(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>limit))throw new RequestError(413,'请求体超过大小限制');
  if(!request.body)throw new RequestError(400,'请求体为空');
  const reader=request.body.getReader();const chunks:Uint8Array[]=[];let total=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
      if(total>limit){await reader.cancel();throw new RequestError(413,'请求体超过大小限制');}chunks.push(value);
    }
  }finally{reader.releaseLock();}
  return Buffer.concat(chunks,total);
}
export function parseDecision(bytes:Buffer){
  let value:unknown;try{value=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new RequestError(400,'卸载参数无效');
  const r=value as Record<string,unknown>;
  if(Object.keys(r).some(k=>!['id','token','data','confirmPurge'].includes(k))||typeof r.id!=='string'||r.id.length>96||
    !/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(r.id)||typeof r.token!=='string'||! /^[a-f0-9]{64}$/.test(r.token)||
    (r.data!=='keep'&&r.data!=='purge')||(r.data==='purge'?r.confirmPurge!==r.id:r.confirmPurge!==undefined))
    throw new RequestError(400,'卸载参数或二次确认无效');
  return {id:r.id,token:r.token,data:r.data,...(r.data==='purge'?{confirmPurge:r.id}:{})} as {id:string;token:string;data:'keep'|'purge';confirmPurge?:string};
}

export function parseActivation(bytes:Buffer){
  let value:unknown;try{value=JSON.parse(bytes.toString('utf8'));}catch{throw new RequestError(400,'JSON 无效');}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new RequestError(400,'启停参数无效');
  const r=value as Record<string,unknown>;
  if(Object.keys(r).length!==3||typeof r.id!=='string'||r.id.length>96||! /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(r.id)||typeof r.enabled!=='boolean'||typeof r.token!=='string'||! /^[a-f0-9]{64}$/.test(r.token))throw new RequestError(400,'启停参数无效');
  return {id:r.id,enabled:r.enabled,token:r.token};
}
