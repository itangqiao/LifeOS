'use client';
import {useEffect,useState} from 'react';
import {catalogImpact,type CatalogSnapshot} from '@/src/supervisor/catalog-impact';
const approvals={matched:'审批匹配',revoked:'已撤销',missing:'缺少审批',changed:'审批已变化'};
const eligibility={eligible:'具备激活资格',blocked:'激活受阻',unknown:'资格待确认'};
export default function UnifiedCatalog(){
 const [data,setData]=useState<CatalogSnapshot|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[query,setQuery]=useState(''),[source,setSource]=useState('all'),[selected,setSelected]=useState<string|null>(null);
 async function load(){
  setLoading(true);setError('');
  try{
   const response=await fetch('/api/plugin-catalog',{cache:'no-store'});
   if(!response.ok)throw Error('插件目录暂不可读取，请核查注册表或依赖关系');
   const next=await response.json() as CatalogSnapshot;setData(next);
   setSelected(id=>next.entries.some(e=>e.id===id)?id:null);
  }catch(e){setError(e instanceof Error?e.message:'查询失败');}finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const rows=data?.entries.filter(r=>(source==='all'||r.source===source)&&(r.name+' '+r.id).toLowerCase().includes(query.trim().toLowerCase()))??[];
 const detail=data?.entries.find(e=>e.id===selected),impact=data&&detail?catalogImpact(data,detail.id):null;
 const ids=(items:string[])=>items.length?items.join('、'):'无';
 return <section className="panel table-panel" aria-label="统一插件目录">
 <div className="toolbar"><div><h2>统一插件目录</h2><p className="muted">已安装静态插件与动态工具 · 依赖影响预览</p></div><button className="btn" onClick={load} disabled={loading}>刷新目录</button></div>
 <div className="toolbar"><div className="tabs">{[['all','全部'],['static','静态插件'],['managed','OCI 工具']].map(([id,label])=><button key={id} className={source===id?'active':''} onClick={()=>setSource(id)}>{label}</button>)}</div><input aria-label="搜索插件目录" placeholder="名称 / 插件 ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 {error&&<p role="alert">{error}{data?'；下方为上次快照。':''}</p>}
 {data&&<p className="muted">共 {data.entries.length} 项 · {new Date(data.checkedAt).toLocaleString('zh-CN')}{data.managedLocked||data.approvalLocked||data.runtimeLocked?' · 运行或审批锁存在':''}</p>}
 {loading&&!data?<div aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>插件</th><th>类型</th><th>版本</th><th scope="col">期望 / 激活资格</th><th>关系</th><th>操作</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><strong>{r.name}</strong><small>{r.id}</small></td><td>{r.source==='static'?'静态':'OCI 工具'}</td><td>{r.version}</td><td><span>{r.desiredEnabled?'期望开启':'期望关闭'}</span><small>{r.draining?'停用中':r.eligibility?eligibility[r.eligibility]:'资格待确认'}</small>{r.source==='managed'&&r.approval&&<small>{approvals[r.approval]}</small>}{!!r.blockedBy?.length&&<small>阻断：{ids(r.blockedBy)}</small>}</td><td>{r.parent&&<small>父级：{r.parent}</small>}{r.children.length} 子模块 / {r.dependencies.length} 依赖</td><td><button className="btn" onClick={()=>setSelected(r.id)}>关系与影响</button></td></tr>)}</tbody></table>{!rows.length&&!error&&<p className="empty">暂无匹配插件</p>}</div>}
 {detail&&impact&&<section className="panel" aria-label="依赖影响详情">
 <div className="toolbar"><h3>{detail.id} · 关系与影响</h3><button className="btn" onClick={()=>setSelected(null)}>关闭详情</button></div>
 <p>父模块：{detail.parent??'无'} · 业务资源声明：{detail.businessResources}</p>
 <p>直接依赖：{ids(detail.dependencies.map(d=>d.id+'@'+d.version))}</p>
 <p>子模块：{ids(detail.children)}</p><p>直接依赖本插件的模块：{ids(detail.dependents)}</p>
 <p>停用可能影响：{ids(impact.disableImpact)}</p>
 <p>激活阻断：{ids(detail.blockedBy??[])}</p>
 <p>卸载影响范围（子模块优先）：{ids(impact.uninstallAffected)}</p>
 <p>外部依赖阻塞：{ids(impact.uninstallBlockers)}</p>
 {!!impact.mixedRemovalBlockers.length&&<div className="alert info">需先独立卸载动态子插件：{ids(impact.mixedRemovalBlockers)}</div>}
 <p className="muted">仅基于已安装声明的影响预览。实际操作需要重新核对状态、运行收据、权限、资源及卸载确认。</p>
 </section>}
 <p className="muted">目录为跨注册表观测，最多支持 200 项完整目录；激活资格仅为快照，实际执行需重新核验。支持静态父级与动态离线子插件；联合卸载暂未开放。</p>
 </section>;
}
