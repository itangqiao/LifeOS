'use client';
import {useEffect,useState,useRef} from 'react';
import {RefreshCw} from 'lucide-react';
import type {KernelTaskSnapshot} from '@/src/supervisor/kernel-intelligence-task';
const labels={running:'执行记录未终结',unconfirmed:'结果未确认',succeeded:'已完成'};
export default function KernelTasks(){
 const [data,setData]=useState<KernelTaskSnapshot|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [filter,setFilter]=useState('all');
 const inflight=useRef(false),alive=useRef(false);
 async function load(){
  if(inflight.current)return;
  inflight.current=true;setLoading(true);
  try{
   const res=await fetch('/api/kernel-tasks',{cache:'no-store'});
   if(!res.ok)throw Error('任务记录暂不可读取');
   const next=await res.json() as KernelTaskSnapshot;
   if(alive.current){setData(next);setError('');}
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'查询失败');}
  finally{inflight.current=false;if(alive.current)setLoading(false);}
 }
 useEffect(()=>{alive.current=true;void load();const timer=setInterval(()=>void load(),5000);return()=>{alive.current=false;clearInterval(timer);};},[]);
 const rows=data?.records.filter(r=>filter==='all'||r.state===filter)??[];
 return <section className="panel table-panel" aria-label="业务任务记录">
 <div className="toolbar"><div><h2>业务任务记录</h2><p className="muted">AI 情报刷新 · 本机只读 · 每 5 秒刷新</p></div><button className="btn" disabled={loading} onClick={()=>void load()}><RefreshCw size={15}/>刷新任务</button></div>
 <div className="toolbar"><div className="tabs">{[['all','全部'],['running','未终结'],['unconfirmed','需核查'],['succeeded','已完成']].map(([id,label])=><button key={id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{label}</button>)}</div></div>
 {error&&<p className="alert error" role="alert">{error}{data?'；保留上次快照。':''}</p>}
 {data&&<p className="muted">共 {data.total} 条 · 未终结 {data.running} · 未确认 {data.unconfirmed} · 最多显示最近 100 条 · {data.locked?'任务锁存在，需确认进程状态':'未观察到任务锁'}</p>}
 {loading&&!data?<div aria-label="加载任务" aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>任务 / ID</th><th>开始时间</th><th>状态</th><th>结束时间</th><th>结果</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><strong>AI 情报刷新</strong><small>{r.id}</small></td><td>{new Date(r.startedAt).toLocaleString('zh-CN')}</td><td><span className={'status '+(r.state==='succeeded'?'on':'')}>{labels[r.state]}</span></td><td>{r.finishedAt?new Date(r.finishedAt).toLocaleString('zh-CN'):'—'}</td><td>{r.state==='succeeded'?<>{r.changed?'页面已更新':'页面无变化'}<small>变化 {r.changeCount} · 历史来源 {r.historicalSources}</small></>:'—'}</td></tr>)}</tbody></table>{data&&!rows.length&&<p className="empty">暂无匹配业务任务</p>}</div>}
 {data&&(data.locked||data.running>0||data.unconfirmed>0)&&<div className="alert info"><strong>中断核查</strong><p>持久收据仅反映记录状态。先核实旧进程、写入者和遗留锁；由本机操作者确认中断后使用 CLI recover，结果标记为未确认，业务页面保持原状。禁止自动重跑或盲目删除锁。</p><pre className="plugin-source">node --experimental-strip-types scripts/kernel-task.ts status</pre></div>}
 <p className="muted">当前页面仅查看历史和状态；执行及恢复仍需本机显式确认。</p>
 </section>;
}
