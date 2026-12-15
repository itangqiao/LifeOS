'use client';
import {useEffect,useState,useRef} from 'react';
import {RefreshCw} from 'lucide-react';
import KernelScheduleSettings from './kernel-schedule-settings';
import type {KernelTaskSnapshot} from '@/src/supervisor/kernel-intelligence-task';
const labels={running:'执行记录未终结',unconfirmed:'结果未确认',succeeded:'已完成',cancelled:'已取消'};
export default function KernelTasks(){
 const [data,setData]=useState<KernelTaskSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [filter,setFilter]=useState('all'),[query,setQuery]=useState('');
 const readHealthy=!!data&&!error;
 const [plan,setPlan]=useState<{token:string;sha256:string}|null>(null),[executing,setExecuting]=useState(false),[preparing,setPreparing]=useState(false),[cancelId,setCancelId]=useState<string|null>(null),[cancelBusy,setCancelBusy]=useState(false),[notice,setNotice]=useState(''),[operationError,setOperationError]=useState('');
 const readVersion=useRef(0),alive=useRef(false);
 async function load(){
  // A completed action must supersede an older in-flight read.
  const version=++readVersion.current;
  const current=()=>alive.current&&readVersion.current===version;
  setLoading(true);
  try{
   const res=await fetch('/api/kernel-tasks',{cache:'no-store'});
   if(!res.ok)throw Error('任务记录暂不可读取');
   const next=await res.json() as KernelTaskSnapshot;
   if(current()){setData(next);setError('');}
  }catch(e){if(current()){setError(e instanceof Error?e.message:'查询失败');setPlan(null);setCancelId(null);}}
  finally{if(current())setLoading(false);}
 }
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[]);
 async function post(body:unknown){
  const res=await fetch('/api/kernel-tasks',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!res.ok)throw Error('任务操作未确认，请刷新状态后核查。');
  return res.json();
 }
 async function preview(){
  if(!readHealthy||data?.locked||data?.running)return;
  setPreparing(true);setOperationError('');setNotice('');setPlan(null);
  try{const p=await post({action:'preview',task:'ai.intelligence.refresh'});if(alive.current)setPlan(p);}
  catch(e){if(alive.current)setOperationError(e instanceof Error?e.message:'预览失败');}
  finally{if(alive.current)setPreparing(false);}
 }
 async function execute(){
  if(!plan||executing||!readHealthy||data?.locked||data?.running)return;
  const p=plan;setPlan(null);setExecuting(true);setOperationError('');setNotice('');
  try{const result=await post({action:'run',task:'ai.intelligence.refresh',confirm:'ai.intelligence.refresh',token:p.token,sha256:p.sha256});if(alive.current)setNotice('任务结果：'+(labels[result.state as keyof typeof labels]??'需核查'));}
  catch(e){if(alive.current)setOperationError(e instanceof Error?e.message:'任务状态未确认');}
  finally{if(alive.current){setExecuting(false);void load();}}
 }
 async function cancel(){
  if(!cancelId||cancelBusy||!readHealthy)return;
  const id=cancelId;setCancelBusy(true);setOperationError('');
  try{await post({action:'cancel',id,confirm:id});if(alive.current){setCancelId(null);setNotice('取消请求已接受；等待采集结束，任务将禁止发布。');}}
  catch(e){if(alive.current){setCancelId(null);setOperationError(e instanceof Error?e.message:'取消未确认');}}
  finally{if(alive.current){setCancelBusy(false);void load();}}
 }
 const rows=data?.records.filter(r=>(filter==='all'||r.state===filter)&&('AI 情报刷新 '+(r.mode==='daily'?'AI 每日情报 ':'')+r.task+' '+r.id).toLowerCase().includes(query.trim().toLowerCase()))??[];
 return <section className="panel table-panel" aria-label="业务任务记录">
 <div className="toolbar"><div><h2>业务任务记录</h2><p className="muted">AI 情报刷新 · 本机操作 · 按需刷新</p></div><button className="btn" disabled={loading} onClick={()=>void load()}><RefreshCw size={15}/>刷新任务</button></div>
 <KernelScheduleSettings/>
 <div className="toolbar"><button className="btn primary" disabled={!readHealthy||!data||data.locked||data.running>0||executing||preparing||!!plan} onClick={()=>void preview()}>发起情报刷新</button>{executing&&<span role="status">任务执行中，可点“刷新任务”查看进度或取消。</span>}</div>
 {plan&&<div className="alert info"><strong>确认刷新 AI 情报</strong><p>采集官方来源并更新已启用的情报页面；当前版本已绑定。采集阶段可请求取消，提交阶段不可撤销。</p><button className="btn primary" disabled={!readHealthy||data?.locked||!!data?.running} onClick={()=>void execute()}>确认执行</button> <button className="btn" onClick={()=>setPlan(null)}>返回</button></div>}
 {cancelId&&<div className="alert info"><strong>确认取消当前任务</strong><p>已开始的请求可能继续到结束；接受取消后本任务禁止发布。</p><button className="btn" disabled={cancelBusy||!readHealthy} onClick={()=>void cancel()}>确认取消</button> <button className="btn" disabled={cancelBusy} onClick={()=>setCancelId(null)}>返回</button></div>}
 {notice&&<p role="status" className="alert info">{notice}</p>}{operationError&&<p role="alert" className="alert error">{operationError}</p>}
 <div className="toolbar"><div className="tabs">{[['all','全部'],['running','未终结'],['unconfirmed','需核查'],['succeeded','已完成'],['cancelled','已取消']].map(([id,label])=><button key={id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{label}</button>)}</div><input aria-label="搜索业务任务" placeholder="任务名称 / ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 {error&&<p className="alert error" role="alert">{error}{data?'；保留上次快照，操作已暂停。':''}</p>}
 {data&&<p className="muted">共 {data.total} 条 · 未终结 {data.running} · 未确认 {data.unconfirmed} · 最多显示最近 100 条 · {data.locked?'任务锁存在，需确认进程状态':'未观察到任务锁'}</p>}
 {loading&&!data?<div aria-label="加载任务" aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>任务 / ID</th><th>开始时间</th><th>状态</th><th>结束时间</th><th>结果 / 操作</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><strong>{r.mode==='daily'?'AI 每日情报':'AI 情报刷新'}</strong><small>{r.id}</small></td><td>{new Date(r.startedAt).toLocaleString('zh-CN')}</td><td><span className={'status '+(r.state==='succeeded'?'on':'')}>{labels[r.state]}</span></td><td>{r.finishedAt?new Date(r.finishedAt).toLocaleString('zh-CN'):'—'}</td><td>{r.state==='succeeded'?<>{r.changed?'页面已更新':'页面无变化'}<small>变化 {r.changeCount} · 历史来源 {r.historicalSources}</small>{r.daily&&<small>日报 {r.daily.day} · 采集 {r.daily.successes}/{r.daily.total} · 入箱 {r.daily.published} / 已存在 {r.daily.existing}</small>}</>:r.state==='running'&&r.phase==='collecting'?<button className="btn" disabled={!readHealthy||!data?.locked||cancelBusy||!!cancelId} onClick={()=>setCancelId(r.id)}>取消任务</button>:r.state==='running'&&r.phase==='cancel-requested'?'取消请求已记录':r.state==='running'&&r.phase==='publishing'?'正在提交，不可取消':'—'}</td></tr>)}</tbody></table>{data&&!rows.length&&<p className="empty">暂无匹配业务任务</p>}</div>}
 {data&&(data.locked||data.running>0||data.unconfirmed>0)&&<div className="alert info"><strong>中断核查</strong><p>持久收据仅反映记录状态。先核实旧进程、写入者和遗留锁；由本机操作者确认中断后使用 CLI recover，结果标记为未确认，业务页面保持原状。禁止自动重跑或盲目删除锁。</p><pre className="plugin-source">node --experimental-strip-types scripts/kernel-task.ts status</pre></div>}
 <p className="muted">仅支持固定 AI 情报刷新。本机操作信任边界；勿通过反向代理或公网暴露。中断恢复仍通过 CLI。</p>
 </section>;
}
