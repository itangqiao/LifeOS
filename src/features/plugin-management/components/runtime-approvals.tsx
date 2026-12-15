'use client';
import { useEffect,useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { ApprovalSnapshot } from '@/src/supervisor/approval-query';
export default function RuntimeApprovals(){
 const [data,setData]=useState<ApprovalSnapshot|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all'),[query,setQuery]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{const r=await fetch('/api/runtime-approvals',{cache:'no-store'});if(!r.ok)throw Error('审批记录暂不可读取');setData(await r.json());}
  catch(e){setError(e instanceof Error?e.message:'查询失败');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const rows=data?.records.filter(r=>(filter==='all'||filter===r.state)&&(r.pluginId+' '+r.approvalId).includes(query.trim().toLowerCase()))??[];
 return <section className="panel table-panel" aria-label="插件权限审批">
 <div className="toolbar"><div><h2>插件权限审批</h2><p className="muted">离线实验授权 · 每个插件当前审批记录</p></div><button className="btn" disabled={loading} onClick={load}><RefreshCw size={15}/>刷新审批</button></div>
 <div className="toolbar"><div className="tabs">{[['all','全部'],['approved','已批准'],['revoked','已撤销']].map(([id,label])=><button key={id} className={filter===id?'active':''} onClick={()=>setFilter(id)}>{label}</button>)}</div><input aria-label="搜索审批记录" placeholder="插件 ID / 审批 ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 {error&&<p role="alert" className="alert error">{error}{data?'；下方为上次快照。':''}</p>}
 {data&&<p className="muted">最近查询：{new Date(data.checkedAt).toLocaleString('zh-CN')} · 共 {data.total} 条，最多展示最近 100 条{data.locked?' · 审批锁存在，可能有活动实验或遗留锁':''}</p>}
 {loading&&!data?<div aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>插件 / 审批 ID</th><th>版本</th><th>运行配置</th><th>审批状态</th><th>更新时间</th></tr></thead><tbody>{rows.map(r=><tr key={r.approvalId}><td><strong>{r.pluginId}</strong><small>{r.approvalId}</small></td><td>{r.version}</td><td>{r.profile}</td><td><span className={'status '+(r.state==='approved'?'on':'')}>{r.state==='approved'?'已批准':'已撤销'}</span></td><td>{new Date(r.updatedAt).toLocaleString('zh-CN')}</td></tr>)}</tbody></table>{!rows.length&&!error&&<p className="empty">暂无匹配审批记录</p>}</div>}
 <p className="muted">批准和撤销由可信本机 CLI 完成。历史运行记录的审批 ID 可用于核查；当前列表只保存最新审批。</p>
 </section>;
}
