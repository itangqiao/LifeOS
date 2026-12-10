'use client';
import {useEffect,useState} from 'react';
import type {ManagedSnapshot} from '@/src/supervisor/managed-query';
const labels={matched:'审批 ID 匹配',revoked:'已撤销',missing:'缺少审批',changed:'审批已变化'};
export default function ManagedTools(){
 const [data,setData]=useState<ManagedSnapshot|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[query,setQuery]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{const r=await fetch('/api/managed-tools',{cache:'no-store'});if(!r.ok)throw Error('动态工具记录暂不可读取');setData(await r.json());}
  catch(e){setError(e instanceof Error?e.message:'查询失败');}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const rows=data?.records.filter(r=>(r.id+' '+r.name).toLowerCase().includes(query.trim().toLowerCase()))??[];
 return <section className="panel table-panel" aria-label="动态工具">
 <div className="toolbar"><div><h2>动态工具</h2><p className="muted">可信本机 OCI 离线工具 · 只读安装记录</p></div><button className="btn" onClick={load} disabled={loading}>刷新动态工具</button></div>
 <div className="toolbar"><input aria-label="搜索动态工具" placeholder="名称 / 插件 ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 {error&&<p role="alert">{error}{data?'；下方为上次快照。':''}</p>}
 {data&&<p className="muted">共 {data.total} 项，最多展示 100 项 · {new Date(data.checkedAt).toLocaleString('zh-CN')}{data.locked?' · 注册表锁存在，可能有活动操作或遗留锁':''}</p>}
 {loading&&!data?<div aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>工具</th><th>版本</th><th>启用设置</th><th>当前审批</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><strong>{r.name}</strong><small>{r.id}</small></td><td>{r.version}</td><td>{r.enabled?'已启用':'已停用'}</td><td>{labels[r.approval]}</td></tr>)}</tbody></table>{!rows.length&&!error&&<p className="empty">暂无匹配动态工具</p>}</div>}
 <p className="muted">启用设置与审批 ID 匹配仅为记录摘要，实际执行仍需 CLI 验证镜像、daemon 和未决运行记录。安装、运行与卸载由本机操作者完成。</p>
 </section>;
}
