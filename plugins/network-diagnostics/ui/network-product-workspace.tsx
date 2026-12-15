'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import NetworkProduct from './network-product';
import type {ProductRequest,ProductResult,StageEvent} from '../src/product-probe';
type State='preview'|'running'|'cancel-requested'|'cancelled'|'unconfirmed'|'completed'|'partial'|'failed';
type Receipt={id:string;revision:string;request:ProductRequest;state:State;events:StageEvent[];result?:ProductResult};
const key='lifeos.network.current-task.v1';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const states:State[]=['preview','running','cancel-requested','cancelled','unconfirmed','completed','partial','failed'];
const terminal=(s:State)=>['cancelled','unconfirmed','completed','partial','failed'].includes(s);
const labels:Record<State,string>={preview:'执行请求尚未确认',running:'正在执行', 'cancel-requested':'已请求取消，当前阶段可能继续结束',cancelled:'已取消，未发布报告',unconfirmed:'任务结果未确认，请核查本机收据',completed:'采集返回，请查看各探测结果',partial:'部分采集阶段异常',failed:'采集失败'};
function receipt(raw:unknown,id?:string):Receipt{
 const x=raw as Receipt;
 if(!x||typeof x!=='object'||typeof x.id!=='string'||!uuid.test(x.id)||(id&&x.id!==id)||typeof x.revision!=='string'||!states.includes(x.state)||!Array.isArray(x.events)||!x.request)throw Error('任务响应格式未确认');
 return x;
}
function matches(a:ProductRequest,b:ProductRequest){return JSON.stringify(a)===JSON.stringify(b);}
async function post(body:unknown){
 const res=await fetch('/api/network-task',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 if(!res.ok)throw Error('任务操作未确认，请核查状态；不会自动重试。');
 return res.json() as Promise<unknown>;
}
function remember(id:string|null){try{if(id)sessionStorage.setItem(key,id);else sessionStorage.removeItem(key);}catch{/* tracking stays in memory */}}
/** Network-only transport. No report in browser storage; read errors hide private
 * evidence and stop mutations. All actual admission remains in the host route. */
export default function NetworkProductWorkspace(){
 const [id,setId]=useState<string|null>(null),[data,setData]=useState<Receipt|null>(null),[healthy,setHealthy]=useState(false),[ready,setReady]=useState(false),[submitting,setSubmitting]=useState(false),[cancelBusy,setCancelBusy]=useState(false),[readError,setReadError]=useState(''),[actionError,setActionError]=useState('');
 const alive=useRef(false),plan=useRef<Receipt|null>(null),mutation=useRef(false),current=useRef<string|null>(null);
 const [reading,setReading]=useState(false);
 const reads=useRef(Promise.resolve()),sequence=useRef(0);
 // Observation and mutation use the same fail-fast catalog lock. Never read
 // just because a new run ID was assigned. A final read supersedes (but
 // cannot race or be dropped by) an explicit progress request still in flight.
 const read=useCallback((taskId:string,signal?:AbortSignal)=>{
  const version=++sequence.current;
  const valid=()=>alive.current&&!signal?.aborted&&current.current===taskId&&version===sequence.current;
  setReading(true);
  reads.current=reads.current.then(async()=>{
   if(!valid())return;
   try{
    const timeout=AbortSignal.timeout(5000);
    const res=await fetch('/api/network-task?id='+encodeURIComponent(taskId),{
     cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout,
    });
    if(!res.ok)throw Error('当前任务暂不可读取，执行操作已暂停。');
    const next=receipt(await res.json(),taskId);
    if(valid()){setData(next);setHealthy(true);setReadError('');}
   }catch{
    if(valid()){setData(null);setHealthy(false);setReadError('当前任务不可读取；已隐藏私有结果，请刷新核查。');}
   }finally{if(valid())setReading(false);}
  });
 },[]);
 useEffect(()=>{
  alive.current=true;
  const controller=new AbortController();
  try{
   const saved=sessionStorage.getItem(key);
   if(saved&&uuid.test(saved)){current.current=saved;setId(saved);read(saved,controller.signal);}
  }catch{/* no persisted tracking */}
  setReady(true);
  return()=>{alive.current=false;plan.current=null;controller.abort();};
 },[read]);
 const mayStart=ready&&(!id||healthy&&!!data&&terminal(data.state))&&!submitting&&!cancelBusy&&!reading;
 async function prepare(request:ProductRequest):Promise<ProductRequest|null>{
  if(mutation.current||!mayStart)return null;
  mutation.current=true;plan.current=null;setActionError('');
  try{
   const next=receipt(await post({action:'preview',request}));
   if(next.state!=='preview'||!matches(next.request,request))throw Error('服务端确认参数不一致');
   if(!alive.current)return null;
   plan.current=next;return next.request;
  }catch{if(alive.current)setActionError('无法取得有效的服务器确认参数，未发起探测。');return null;}
  finally{mutation.current=false;}
 }
 async function start(request:ProductRequest){
  const p=plan.current;
  if(mutation.current||!mayStart||!p||!matches(p.request,request))return;
  mutation.current=true;plan.current=null;setSubmitting(true);setActionError('');setReadError('');setHealthy(false);setData(null);
  current.current=p.id;remember(p.id);setId(p.id);
  try{await post({action:'run',id:p.id,confirm:p.id});}
  catch{if(alive.current)setActionError('执行响应未确认；请查看真实任务收据，不要重复提交。');}
  finally{mutation.current=false;if(alive.current){setSubmitting(false);void read(p.id);}}
 }
 async function cancel(){
  if(mutation.current&&!submitting||!id||!healthy||data?.state!=='running'||cancelBusy||reading)return;
  // Run POST may still be awaiting the collector, so cancellation is independent.
  setCancelBusy(true);setActionError('');
  try{await post({action:'cancel',id,confirm:id});}
  catch{if(alive.current)setActionError('取消响应未确认，请核查任务状态。');}
  finally{if(alive.current){setCancelBusy(false);void read(id);}}
 }
 const [forgetConfirm,setForgetConfirm]=useState(false);
 function forget(){
  if(submitting||cancelBusy||mutation.current)return;
  sequence.current++;setReading(false);current.current=null;plan.current=null;remember(null);setId(null);setData(null);setHealthy(false);setReadError('');setActionError('');setForgetConfirm(false);
 }
 const busy=submitting||!!id&&(!healthy||!data||!terminal(data.state));
 return <>
 <NetworkProduct start={mayStart?request=>void start(request):undefined} prepare={prepare} busy={busy} events={healthy?data?.events:[]} result={healthy?data?.result??null:null} error={[readError,actionError].filter(Boolean).join(' ')} status={healthy&&data?labels[data.state]:submitting&&!readError?'已提交，重新读取任务收据可查看进度或取消':''} cancel={healthy&&data?.state==='running'?()=>void cancel():undefined} cancelBusy={cancelBusy||reading}/>
 {id&&<div className="toolbar"><button className="btn" disabled={reading||cancelBusy} onClick={()=>read(id)}>重新读取任务收据</button>{(!healthy||data?.state==='preview'||data?.state==='unconfirmed')&&!submitting&&<button className="btn" onClick={()=>setForgetConfirm(true)}>停止本页跟踪</button>}</div>}
 {forgetConfirm&&<div className="alert info"><p>仅清除本标签页的任务 ID，不取消、删除或重试服务器任务。请先核实本机执行锁。</p><button className="btn" disabled={submitting||cancelBusy} onClick={forget}>确认停止跟踪</button> <button className="btn" onClick={()=>setForgetConfirm(false)}>返回</button></div>}
 </>;
}
