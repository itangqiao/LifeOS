import {NextRequest,NextResponse} from 'next/server';
import {FilesystemSupervisor} from '@/src/supervisor/filesystem';
import {checkLocalRequest,readBoundedBody,RequestError} from '@/src/supervisor/web-policy';
import {archive,Conflict,InvalidImport,ArchiveCapacityExceeded} from '../archive';
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function handle(req:NextRequest,write:boolean){
  try{
    checkLocalRequest(req.headers,write);
    if(req.nextUrl.search||req.headers.get('sec-fetch-site')!=='same-origin'||req.headers.get('x-lifeos-reading')!=='1')
      throw new RequestError(403,'请从本机知识精读页面访问');
    let input:unknown;
    if(write){
      const bytes=await readBoundedBody(req,12*1024*1024,'application/json');
      try{input=JSON.parse(bytes.toString('utf8'));}catch{throw new InvalidImport();}
    }
    const store=new FilesystemSupervisor(process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store',undefined,undefined,500);
    return json(await store.withReadingNotes((dir,rev)=>archive(dir,rev,input)),write?201:200);
  }catch(e){
    if(e instanceof RequestError)return json({error:e.message},e.status);
    if(!write&&e instanceof Error&&e.message==='store locked; catalog write coordination active or stale; inspect before recovery')
      return json({error:'资料库正在处理其他操作，请稍后重试。'},409);
    if(e instanceof ArchiveCapacityExceeded)return json({error:'资料库已达 24 MiB 上限，原档案保持不变。'},413);
    if(e instanceof InvalidImport)return json({error:'请核对来源、字幕文件与正文，并检查容量限制。历史笔记仅支持读取。'},400);
    if(e instanceof Conflict)return json({error:'资料已存在、插件状态已变更或未确认，请刷新核对。'},409);
    if(e instanceof Error&&e.message==='reading installation inactive')return json({error:'请先启用兼容版本的知识精读。'},403);
    return json({error:'无法访问私有档案，请检查存储权限和文件状态。'},503);
  }
}
export function GET(req:NextRequest){return handle(req,false);}
export function POST(req:NextRequest){return handle(req,true);}
