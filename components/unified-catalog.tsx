'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {catalogImpact,type CatalogSnapshot} from '@/src/supervisor/catalog-impact';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
import type {ServiceHealth} from '@/src/supervisor/service-health';
import type {WebdeckServiceStatus} from '@/src/supervisor/webdeck-control';
import {lifecycleRows} from '@/src/modules/plugin-lifecycle';
import {PluginLifecycleDetails,lifecycleLabels,type BuiltinObservation} from './plugin-lifecycle-details';
import styles from './plugin-lifecycle.module.css';
const approvals={matched:'审批匹配',revoked:'已撤销',missing:'缺少审批',changed:'审批已变化'};
const eligibility={eligible:'具备激活资格',blocked:'激活受阻',unknown:'资格待确认'};
async function get<T>(url:string):Promise<T>{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('读取失败');return r.json();}
export default function UnifiedCatalog({snapshot=null,health=null,onManage,detailId,onCloseDetail,onDeveloperPreview}:{snapshot?:ActivationSnapshot|null;health?:ServiceHealth|null;onManage?:(id:string,source:string)=>void;detailId?:string;onCloseDetail?:()=>void;onDeveloperPreview?:()=>void}){
 const [data,setData]=useState<CatalogSnapshot|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[query,setQuery]=useState(''),[source,setSource]=useState('all'),[selected,setSelected]=useState<string|null>(detailId??null);
 const [builtin,setBuiltin]=useState<BuiltinObservation|null>(null),[webdeck,setWebdeck]=useState<WebdeckServiceStatus|null>(null),[status,setStatus]=useState('all'),[observedToken,setObservedToken]=useState<string|null>(null);
 const dialog=useRef<HTMLDialogElement>(null),seq=useRef(0);
 async function load(){
  const version=++seq.current;setLoading(true);setError('');setBuiltin(null);setWebdeck(null);
  const [catalog]=await Promise.allSettled([get<CatalogSnapshot>('/api/plugin-catalog')]);
  const [available,service]=await Promise.allSettled([get<BuiltinObservation>('/api/plugins?builtin=catalog'),get<WebdeckServiceStatus>('/api/plugins?health=webdeck')]);
  if(version!==seq.current)return;
  if(catalog.status==='fulfilled'){setData(catalog.value);setObservedToken(snapshot?.token??null);}else setError('插件目录暂不可读取，请核查注册表或依赖关系');
  if(available.status==='fulfilled')setBuiltin(available.value);
  if(service.status==='fulfilled')setWebdeck(service.value);
  setLoading(false);
 }
 useEffect(()=>{void load();return()=>{seq.current++;};},[snapshot?.token]);
 useEffect(()=>{if(selected&&!dialog.current?.open)dialog.current?.showModal();},[selected]);
 const close=()=>{dialog.current?.close();setSelected(null);onCloseDetail?.();};
 const all=lifecycleRows(data,snapshot);
 const stale=!data||!snapshot||!!error||loading||observedToken!==snapshot.token;
 const rows=all.filter(r=>(source==='all'||r.source===source)&&(status==='all'||!stale&&r.activation===status)&&(r.name+' '+r.id).toLowerCase().includes(query.trim().toLowerCase()));
 const chosen=all.find(e=>e.id===selected),detail=chosen?.entry,impact=data&&detail?catalogImpact(data,detail.id):null;
 const currentBuiltin=!stale&&builtin?.token===snapshot?.token?builtin:null;
 const ids=(items:string[])=>items.length?items.join('、'):'无';
 return <section className={detailId?undefined:'panel table-panel'} aria-label={detailId?'插件详情':'统一插件目录'}>
 {!detailId&&<><div className="toolbar"><div><h2>统一插件目录</h2><p className="muted">发现、安装、依赖及运行观测</p></div><button className="btn" onClick={()=>void load()} disabled={loading}>刷新目录</button></div>
 <div className="toolbar"><div className="tabs">{[['all','全部'],['static','静态插件'],['managed','OCI 工具'],['discovered','已发现']].map(([id,label])=><button key={id} className={source===id?'active':''} onClick={()=>setSource(id)}>{label}</button>)}</div></div>
 <div className={styles.filters}><label>状态 <select aria-label="目录生命周期状态" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">全部</option>{Object.entries(lifecycleLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><input aria-label="搜索插件目录" placeholder="名称 / 插件 ID" value={query} onChange={e=>setQuery(e.target.value)}/></div>
 {error&&<p role="alert">{error}{data?'；下方为上次快照，状态待复核。':''}</p>}
 {data&&<p className="muted">已登记 {data.entries.length} 项 · {new Date(data.checkedAt).toLocaleString('zh-CN')}{data.managedLocked||data.approvalLocked||data.runtimeLocked?' · 运行或审批锁存在':''}</p>}
 {loading&&!data?<div aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>插件</th><th>类型</th><th>版本</th><th scope="col">期望 / 激活资格</th><th>关系</th><th>操作</th></tr></thead><tbody>{rows.map(row=>{const r=row.entry;return <tr key={row.id}><td><strong title={row.id}>{row.name}</strong><small className="sr-only">{row.id}</small></td><td>{row.source==='static'?'静态':row.source==='managed'?'OCI 工具':'已发现'}</td><td>{row.version??'—'}</td><td><span>{stale?'状态待复核':r?(r.desiredEnabled?'期望开启':'期望关闭'):lifecycleLabels[row.activation]}</span>{r&&!stale&&<><small>{r.draining?'停用中':r.eligibility?eligibility[r.eligibility]:'资格待确认'}</small>{r.source==='managed'&&r.approval&&<small>{approvals[r.approval]}</small>}{!!r.blockedBy?.length&&<small>阻断：{ids(r.blockedBy)}</small>}</>}</td><td>{r?<>{r.parent&&<small>父级：{r.parent}</small>}{r.children.length||r.dependencies.length?<>{r.children.length} 子模块 / {r.dependencies.length} 依赖</>:r.parent?null:'—'}</>:'安装后检查'}</td><td><button className="btn" onClick={()=>setSelected(row.id)}>关系与影响</button></td></tr>})}</tbody></table>{!rows.length&&!error&&<p className="empty">暂无匹配插件</p>}</div>}
 </>}
 <dialog ref={dialog} className={styles.drawer} aria-label="插件生命周期抽屉" onCancel={e=>{e.preventDefault();close();}}>
 {!chosen&&selected&&<><div className={styles.head}><h3>插件详情</h3><button className="btn" onClick={close}>关闭详情</button></div><p role="status">{loading?'正在读取插件详情…':error||'当前目录未找到该插件，请重新检查。'}</p><button className="btn" disabled={loading} onClick={()=>void load()}>重新检查</button></>}
 {chosen&&<><div className={styles.head}><div><h3>{chosen.name}</h3><small className="muted">{chosen.id}</small></div><button className="btn" onClick={close}>关闭详情</button></div>
 <PluginLifecycleDetails row={chosen} builtin={currentBuiltin} health={health} webdeck={stale?null:webdeck} stale={stale}/>
 {detail&&impact&&<section aria-label="依赖影响详情">
 <h3>关系与影响</h3><p>父模块：{detail.parent??'无'} · 业务资源声明：{detail.businessResources}</p>
 <p>直接依赖：{ids(detail.dependencies.map(d=>d.id+'@'+d.version))}</p>
 <p>子模块：{ids(detail.children)}</p><p>直接依赖本插件的模块：{ids(detail.dependents)}</p>
 <p>停用可能影响：{ids(impact.disableImpact)}</p><p>激活阻断：{ids(detail.blockedBy??[])}</p>
 <p>卸载影响范围（子模块优先）：{ids(impact.uninstallAffected)}</p>
 <p>外部依赖阻塞：{ids(impact.uninstallBlockers)}</p>
 {!!impact.mixedRemovalBlockers.length&&<div className="alert info">需先独立卸载动态子插件：{ids(impact.mixedRemovalBlockers)}</div>}
 <p className="muted">依赖影响是观测快照，实际操作须重新校验。</p></section>}
 <div className={styles.actions}>{onDeveloperPreview&&!stale&&<button className="btn" onClick={()=>{close();onDeveloperPreview();}}>开发者预览</button>}{chosen.id==='webdeck.bookmarks'&&<Link className="btn" href="/?page=settings&amp;section=services">服务管理</Link>}{chosen.id==='ai.intelligence'&&<Link className="btn" href="/?page=audit&amp;section=tasks">业务任务</Link>}{chosen.source==='managed'&&<Link className="btn" href="/?page=settings&amp;section=approvals">权限审批</Link>}{onManage&&<button className="btn primary" onClick={()=>{close();onManage(chosen.id,chosen.source);}}>前往实际管理</button>}<button className="btn" disabled={loading} onClick={()=>void load()}>重新检查</button></div></>}
 </dialog>
 {!detailId&&<p className="muted">最多 200 项目录观测；安装、启停、升级与卸载复用原有管理入口和权限校验。</p>}
 </section>;
}
