'use client';
import Link from 'next/link';
import {ProductSidebar,useProductShell} from '@/src/shell/components/product-shell';
import {usePluginWorkspace} from '@/components/plugin-apps';
import {enabledPluginApps} from '@/src/modules/plugin-apps';
import HomeDashboard from './home-dashboard';
import {PluginSettingsTools,PluginAuditTools} from '@/src/features/plugin-management/components/plugin-admin-tools';
import { useMemo, useState, type ReactNode } from 'react';
import { Blocks, LayoutDashboard, History, Settings, ChevronDown, ChevronRight, Search, RefreshCw, PanelLeftClose, PanelLeftOpen, Package, Rss, Network, Server } from 'lucide-react';
import type { Manifest } from '@/src/modules/catalog';
import { createEngine, type State, type Action } from '@/src/modules/engine';
const icons={情报:Rss,工具:Network,资产:Server};
const actions={install:'安装登记',enable:'启用',disable:'禁用',uninstall:'卸载登记'};
const pages=[{name:'概览',icon:LayoutDashboard},{name:'规划目录',icon:Blocks},{name:'操作日志',icon:History},{name:'系统设置',icon:Settings}];
export default function Workbench({catalog,initial,page='概览',section}:{catalog:readonly Manifest[];initial:State;page?:string;section?:string}){
 const {collapsed,toggleCollapsed}=useProductShell();
 const workspace=usePluginWorkspace();
 const [dashboardRevision,setDashboardRevision]=useState(0);
 const engine=useMemo(()=>createEngine(catalog),[catalog]);
 const [state,setState]=useState(initial),[tab,setTab]=useState('全部模块'),[query,setQuery]=useState('');
 const [expanded,setExpanded]=useState<string[]>(catalog.filter(m=>!m.parent).map(m=>m.id)),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const installed=catalog.filter(m=>engine.installed(state,m.id)),active=installed.filter(m=>engine.effective(state,m.id));
 async function refresh(){setBusy(true);setError('');try{const r=await fetch('/api/modules',{cache:'no-store'});if(!r.ok)throw new Error('刷新失败');setState((await r.json()).state);}catch(e){setError(String(e));}finally{setBusy(false);}}
 const matches=(m:Manifest)=>(tab==='全部模块'||(tab==='已安装'&&engine.installed(state,m.id))||(tab==='未安装'&&!engine.installed(state,m.id)))&&(!query.trim()||(m.id+' '+m.name+' '+m.description).toLowerCase().includes(query.trim().toLowerCase()));
 const visible=(m:Manifest):boolean=>matches(m)||catalog.filter(c=>c.parent===m.id).some(visible);
 function moduleRow(m:Manifest,depth=0):ReactNode{if(!visible(m))return null;const children=catalog.filter(c=>c.parent===m.id);const ready=engine.installed(state,m.id),effective=engine.effective(state,m.id),desired=state.entries[m.id]?.desiredEnabled;const Icon=depth?Package:icons[m.category];const open=expanded.includes(m.id)||!!query||tab!=='全部模块';
 return <div key={m.id}><div className="module-row"><div className="module-main" style={{paddingLeft:depth*18}}>{children.length?<button className="icon-btn" aria-label={open?'折叠子模块':'展开子模块'} onClick={()=>setExpanded(v=>v.includes(m.id)?v.filter(x=>x!==m.id):[...v,m.id])}>{open?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</button>:<span className="tree-spacer"/>}<span className="module-icon"><Icon size={19}/></span><div><strong>{m.name}</strong><small>{m.description}</small></div></div><span>{m.version}</span><span className="status">{!ready?'未登记':effective?'历史开启':desired?'历史依赖暂停':'历史关闭'}</span><span className="muted">规划模块</span><div className="actions"><span className="muted">历史记录</span></div></div>{open&&children.map(c=>moduleRow(c,depth+1))}</div>;}
 return <div className={'shell '+(collapsed?'collapsed':'')}><ProductSidebar snapshot={workspace.snapshot} pending={workspace.loading} page={page}/><main className="main"><header className="topbar"><div><button className="icon-btn" aria-label="切换侧栏" onClick={toggleCollapsed}>{collapsed?<PanelLeftOpen size={19}/>:<PanelLeftClose size={19}/>}</button><span className="muted">工作台</span><ChevronRight size={14}/><strong>{page}</strong></div><span className="local-label">● 本地实例</span></header><div className="content"><div className="page-head"><div><h1>{page==='概览'?'我的工作台':page}</h1><p className="muted">{page==='概览'?'个人生活 · 日常计划与时间进度':'个人工作台 · 管理与设置'}</p></div><button className="btn" onClick={()=>{workspace.refresh();if(page==='概览')setDashboardRevision(n=>n+1);else void refresh();}} disabled={busy||workspace.loading}><RefreshCw size={15}/>刷新</button></div>
 {workspace.error&&<div role="alert" className="alert error">
  应用列表读取失败，暂时无法确认已启用的应用。{' '}
  <button type="button" className="btn" disabled={workspace.loading} onClick={workspace.refresh}>
   {workspace.loading?'重试中…':'重试读取应用'}
  </button>
 </div>}
 {error&&<div role="alert" className="alert error">{error}</div>}
 {page==='规划目录'&&<div className="stats">{[['模块目录',catalog.length],['已安装登记',installed.length],['历史开启',active.length],['历史暂停 / 关闭',installed.length-active.length]].map(([name,value])=><div className="stat" key={name}><span className="muted">{name}</span><strong>{value}</strong></div>)}</div>}
 {page==='概览'&&!workspace.loading&&!workspace.error&&workspace.snapshot&&enabledPluginApps(workspace.snapshot).length===0&&(
  <p className="alert">还没有启用的应用，<Link className="underline" href="/plugins">前往插件管理</Link></p>
 )}
 {page==='概览'&&<HomeDashboard revision={dashboardRevision}/>}
 {page==='规划目录'&&<><div className="alert info">历史规划目录仅供查阅；实际插件安装、启用、停用及卸载统一进入「插件管理」。</div><section className="panel table-panel"><div className="toolbar"><div className="tabs">{['全部模块','已安装','未安装'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div><label className="search"><Search size={16}/><input aria-label="搜索模块" placeholder="搜索模块" value={query} onChange={e=>setQuery(e.target.value)}/></label></div><div className="table-scroll"><div className="module-table"><div className="module-row table-header"><span>模块名称</span><span>版本</span><span>状态</span><span>实现状态</span><span>记录类型</span></div>{catalog.filter(m=>!m.parent).map(m=>moduleRow(m))}{!catalog.some(matches)&&<p className="empty">没有符合条件的模块</p>}</div></div><div className="table-footer">共 {catalog.length} 个目录条目</div></section></>}
 {page==='操作日志'&&<PluginAuditTools section={section} history={<section className="panel"><h2>历史规划登记日志</h2>{state.audit.length===0?<p>暂无操作记录</p>:[...state.audit].reverse().map((a,i)=><div className="audit" key={i}><strong>{actions[a.action as Action]??a.action}</strong><span>{a.id} · {a.affected.join('、')} {a.data?'· 数据意向：'+a.data:''}</span><time>{new Date(a.at).toLocaleString('zh-CN')}</time></div>)}</section>}/>}
 {page==='系统设置'&&<PluginSettingsTools snapshot={workspace.snapshot} section={section}/>}</div></main>
 </div>;
}
