import {lstat,realpath,mkdir,open,rename,unlink,rmdir} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {acquireStaticStoreLock} from './static-store-lock.ts';
import {deliveryPriorities,deliveryStates,acceptanceStates,type DeliveryInput,type DeliverySnapshot,type DeliveryRow,type GithubDelivery} from '../modules/plugin-delivery.ts';
export class DeliveryInvalid extends Error {}
export class DeliveryConflict extends Error {}
const maxBytes=512*1024,maxRows=100;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const shaPattern=/^[a-f0-9]{40}$/;
const keys=['pluginId','window','title','priority','state','pr','acceptance','evidenceSha','steps','result'];
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
const own=(s:{uid:number;mode:number})=>(s.mode&0o077)===0&&(typeof process.getuid!=='function'||s.uid===process.getuid());
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new DeliveryInvalid('对象格式无效');return v as Record<string,unknown>;};
const exact=(v:Record<string,unknown>,expected:string[])=>Object.keys(v).length===expected.length&&expected.every(k=>Object.hasOwn(v,k));
const txt=(v:unknown,max:number,required=false)=>{if(typeof v!=='string'||v.length>max||required&&!v.trim()||v.includes('\0'))throw new DeliveryInvalid('文本格式无效');return v.trim();};
export function parseDeliveryInput(raw:unknown):DeliveryInput{
 const v=obj(raw);if(!exact(v,keys))throw new DeliveryInvalid('交付字段无效');
 const pluginId=txt(v.pluginId,96,true);
 if(!/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/.test(pluginId))throw new DeliveryInvalid('插件 ID 无效');
 if(!deliveryPriorities.includes(v.priority as DeliveryInput['priority'])||!deliveryStates.includes(v.state as DeliveryInput['state'])||!acceptanceStates.includes(v.acceptance as DeliveryInput['acceptance']))throw new DeliveryInvalid('状态无效');
 const pr=v.pr;if(pr!==null&&!(typeof pr==='number'&&Number.isSafeInteger(pr)&&pr>0&&pr<=9999999))throw new DeliveryInvalid('PR 编号无效');
 const evidenceSha=txt(v.evidenceSha,40),steps=txt(v.steps,1200),result=txt(v.result,1200);
 if(evidenceSha&&!shaPattern.test(evidenceSha))throw new DeliveryInvalid('需要完整提交 SHA');
 if(v.acceptance!=='pending'&&(!evidenceSha||!steps||!result))throw new DeliveryInvalid('验收结果需要提交、步骤和实际结果');
 if(v.state==='done'&&v.acceptance!=='passed')throw new DeliveryInvalid('完成必须有通过的人工验收记录');
 return {pluginId,window:txt(v.window,48,true),title:txt(v.title,160,true),priority:v.priority as DeliveryInput['priority'],state:v.state as DeliveryInput['state'],pr:pr as number|null,acceptance:v.acceptance as DeliveryInput['acceptance'],evidenceSha,steps,result};
}
function parseSnapshot(raw:unknown):DeliverySnapshot{
 const v=obj(raw);if(!exact(v,['revision','rows'])||typeof v.revision!=='number'||!Number.isSafeInteger(v.revision)||v.revision<0||!Array.isArray(v.rows)||v.rows.length>maxRows)throw new DeliveryInvalid('交付存储无效');
 const rows=v.rows.map(raw=>{const r=obj(raw);if(!exact(r,[...keys,'id','updatedAt'])||typeof r.id!=='string'||!idPattern.test(r.id)||typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt)))throw new DeliveryInvalid('交付记录无效');
 const {id,updatedAt,...input}=r;return {...parseDeliveryInput(input),id:id as string,updatedAt:updatedAt as string};});
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new DeliveryInvalid('重复交付记录');
 return {revision:v.revision,rows};
}
async function directory(root:string,create:boolean){
 const path=resolve(root),s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||(s.mode&0o022)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe delivery root');
 const dir=join(await realpath(path),'.kernel-delivery');
 if(create)await mkdir(dir,{mode:0o700}).catch(e=>{if(!missing(e)&&(e as NodeJS.ErrnoException).code!=='EEXIST')throw e;else if(missing(e))throw e;});
 const d=await lstat(dir);if(!d.isDirectory()||d.isSymbolicLink()||!own(d)||await realpath(dir)!==dir)throw Error('unsafe delivery directory');
 return dir;
}
async function read(dir:string):Promise<DeliverySnapshot>{
 let f;try{f=await open(join(dir,'records.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}catch(e){if(missing(e))return {revision:0,rows:[]};throw e;}
 try{const s=await f.stat();if(!s.isFile()||s.nlink!==1||!own(s)||s.size>maxBytes)throw Error('unsafe delivery file');
 const bytes=await f.readFile();if(bytes.length>maxBytes)throw Error('delivery file too large');return parseSnapshot(JSON.parse(bytes.toString('utf8')));}finally{await f.close();}
}
export async function readDelivery(root:string):Promise<DeliverySnapshot>{
 let dir;try{dir=await directory(root,false);}catch(e){if(missing(e))return {revision:0,rows:[]};throw e;}return read(dir);
}
export async function saveDelivery(root:string,raw:unknown):Promise<DeliverySnapshot>{
 const v=obj(raw);if(!exact(v,['revision','id','record'])||typeof v.revision!=='number'||!Number.isSafeInteger(v.revision)||v.revision<0||v.id!==null&&(typeof v.id!=='string'||!idPattern.test(v.id)))throw new DeliveryInvalid('保存参数无效');
 const input=parseDeliveryInput(v.record),dir=await directory(root,true),lock=join(dir,'.write-lock');
 try{await acquireStaticStoreLock(lock,500);}catch{throw new DeliveryConflict('交付记录正被其他窗口修改，请刷新');}
 try{
 const old=await read(dir);if(old.revision!==v.revision)throw new DeliveryConflict('交付记录已变化，请刷新后再提交');
 const row:DeliveryRow={...input,id:typeof v.id==='string'?v.id:randomUUID(),updatedAt:new Date().toISOString()};
 const previous=old.rows.find(r=>r.id===v.id);
 if(v.id!==null&&!previous)throw new DeliveryConflict('记录已变化');
 if(previous&&(previous.pr!==input.pr||previous.pluginId!==input.pluginId)&&(input.acceptance!=='pending'||input.evidenceSha||input.steps||input.result))throw new DeliveryInvalid('更换插件或 PR 后需重新记录验收');
 const rows=v.id===null?[...old.rows,row]:old.rows.map(r=>r.id===v.id?row:r);
 if(rows.length>maxRows)throw new DeliveryInvalid('记录达到上限');
 const next=parseSnapshot({revision:old.revision+1,rows}),bytes=Buffer.from(JSON.stringify(next));
 if(bytes.length>maxBytes)throw new DeliveryInvalid('交付记录超过容量');
 const target=join(dir,'records.json'),tmp=join(dir,'.tmp-'+randomUUID());
 const f=await open(tmp,'wx',0o600);try{try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}await rename(tmp,target);}finally{await unlink(tmp).catch(e=>{if(!missing(e))throw e;});}
 return next;
 }finally{await rmdir(lock);}
}
const repo='https://api.github.com/repos/itangqiao/LifeOS';
async function github(path:string,fetcher:typeof fetch){
 const r=await fetcher(repo+path,{headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!r.ok||!r.body)throw Error('GitHub unavailable: '+r.status);
 const reader=r.body.getReader();let total=0;const chunks:Uint8Array[]=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>2*1024*1024){await reader.cancel();throw Error('GitHub response too large');}chunks.push(value);}}finally{reader.releaseLock();}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export async function fetchDeliveryGithub(pr:number,fetcher:typeof fetch=fetch):Promise<GithubDelivery>{
 if(!Number.isSafeInteger(pr)||pr<1||pr>9999999)throw new DeliveryInvalid('PR 编号无效');
 const p=await github('/pulls/'+pr,fetcher);
 if(p.number!==pr||p.base?.repo?.full_name!=='itangqiao/LifeOS'||!shaPattern.test(p.head?.sha??'')||typeof p.head?.ref!=='string'||typeof p.base?.ref!=='string')throw Error('unexpected PR');
 const data=await github('/actions/runs?head_sha='+p.head.sha+'&per_page=30',fetcher);
 if(!Array.isArray(data.workflow_runs)||typeof data.total_count!=='number')throw Error('unexpected workflow data');
 const runs:GithubDelivery['runs']=data.workflow_runs.filter((r:any)=>r.head_sha===p.head.sha&&Number.isSafeInteger(r.id)&&r.id>0).slice(0,30).map((r:any)=>({id:r.id,name:String(r.name).slice(0,120),status:String(r.status),conclusion:typeof r.conclusion==='string'?r.conclusion:null,attempt:Number.isSafeInteger(r.run_attempt)?r.run_attempt:1}));
 const names=new Set<string>();
 for(const run of runs){if(!['Foundation CI','Business application workspace','WebDeck W1 authenticated HTTPS'].includes(run.name)||names.has(run.name))continue;names.add(run.name);
 try{const d=await github('/actions/runs/'+run.id+'/attempts/'+run.attempt+'/jobs?per_page=30',fetcher);
 if(!Array.isArray(d.jobs))throw Error('unexpected jobs');
 run.browserSteps=d.jobs.flatMap((j:any)=>Number.isSafeInteger(j.id)&&Array.isArray(j.steps)?j.steps.filter((s:any)=>['Local application smoke test','Real business packages and workspace lifecycle (fictional/offline data)','Actual PostgreSQL and HTTPS sessions'].includes(s.name)).map((s:any)=>({jobId:j.id,name:s.name,conclusion:typeof s.conclusion==='string'?s.conclusion:null})):[]);
 }catch{run.stepsUnavailable=true;}
 }
 return {pr,title:String(p.title).slice(0,200),branch:p.head.ref.slice(0,200),base:p.base.ref.slice(0,200),head:p.head.sha,state:p.merged?'merged':String(p.state),draft:p.draft===true,mergeable:typeof p.mergeable==='boolean'?p.mergeable:null,checkedAt:new Date().toISOString(),totalRuns:data.total_count,runs};
}
