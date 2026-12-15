'use client';
import { useEffect,useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { RunSnapshot } from '@/src/supervisor/run-query';
const labels={pending:'待确认',cleaned:'已清理',uncertain:'需核查'};
export default function RuntimeRuns(){
 const [data,setData]=useState<RunSnapshot|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all'),[query,setQuery]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{const r=await fetch('/api/runtime-runs',{cache:'no-store'});if(!r.ok)throw Error('运行记录暂不可读取');setData(await r.json());}
  catch(e){setError(e instanceof Error?e.message:'查询失败');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const rows=data?.records.filter(r=>(filter==='all'||r.state===filter)&&(r.pluginId+' '+r.runId+' '+(r.approvalId??'')).includes(query.trim().toLowerCase()))??[];
 return <section className="panel table-panel" aria-label="实验运行记录">
 <div className="toolbar"><div><h2>实验运行记录</h2><p className="muted">只读收据 · 不代表容器实时状态</p></div><button className="btn" disabled={loading} onClick={load}><RefreshCw size={15}/>刷新运行记录</button></div>
 <div className="toolbar"><div className="tabs">{[['all','全部'],['pending','待确认'],['uncertain','需核查'],['cleaned','已清理']].map(([id,label])=><button key={id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{label}</button>)}</div><input aria-label="搜索运行记录" placeholder="插件 / 运行 / 审批 ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 {error&&<p role="alert" className="alert error">{error}{data?'；下方为上次快照。':''}</p>}
 {data&&<p className="muted">最近查询：{new Date(data.checkedAt).toLocaleString('zh-CN')} · 共 {data.total} 条，最多展示最近 100 条{data.locked?' · 收据锁存在，可能正在运行或需人工检查':''}</p>}
 {loading&&!data?<div aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>插件 / 运行 ID</th><th>版本</th><th>创建时间</th><th>收据状态</th><th>退出码</th><th>执行时审批 ID</th></tr></thead><tbody>{rows.map(r=><tr key={r.runId}><td><strong>{r.pluginId}</strong><small>{r.runId}</small></td><td>{r.version}</td><td>{new Date(r.createdAt).toLocaleString('zh-CN')}</td><td><span className={'status '+(r.state==='cleaned'?'on':'')}>{labels[r.state]}</span>{r.cleanupSource==='recovery'&&<small>恢复清理</small>}</td><td>{r.exitCode??'—'}</td><td><small>{r.approvalId??'历史记录未关联'}</small></td></tr>)}</tbody></table>{!rows.length&&!error&&<p className="empty">暂无匹配运行记录</p>}</div>}
 <p className="muted">需恢复的记录请由本机操作者执行 CLI；当前页面无容器控制权限。</p>
 </section>;
}
