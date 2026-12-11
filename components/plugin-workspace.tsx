'use client';
import Link from 'next/link';
import ThemeSwitch from './theme-switch';
import {useState} from 'react';
import KernelTasks from './kernel-tasks';
import {Blocks,LayoutDashboard,Package,RefreshCw,ChevronRight,ExternalLink} from 'lucide-react';
import {enabledPluginApps,staticPluginHref} from '@/src/modules/plugin-apps';
import {PluginAppLinks,usePluginWorkspace} from './plugin-apps';
export default function PluginWorkspace({id}:{id:string}){
 const state=usePluginWorkspace();
 const [view,setView]=useState<'report'|'tasks'>('report');
 const app=enabledPluginApps(state.snapshot).find(s=>s.manifest.id===id);
 const name=app?.manifest.name??'应用';
 const ready=!!app&&state.health?.state==='ready';
 const intelligence=id==='ai.intelligence';
 const showTasks=intelligence&&view==='tasks';
 return <div className="shell"><aside className="sidebar"><div className="brand"><span className="brand-mark"><Blocks size={23}/></span><div className="brand-copy"><strong>LifeOS</strong><small>个人工作台</small></div></div><p className="nav-caption">工作空间</p><Link href="/" className="nav-item" aria-label="工作台" title="工作台"><LayoutDashboard size={18}/><span>工作台</span></Link><Link href="/plugins" className="nav-item" aria-label="插件管理" title="插件管理"><Package size={18}/><span>插件管理</span></Link><PluginAppLinks snapshot={state.snapshot} currentId={id}/><div className="sidebar-bottom">本地开发 · v0.1.0</div></aside><main className="main app-workspace"><header className="topbar"><div><Link href="/" className="muted">工作台</Link><ChevronRight size={14}/><strong>{name}</strong></div><div className="app-workspace-actions header-end">{ready&&!showTasks&&<a className="btn" href={staticPluginHref(id)} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>新标签查看</a>}{!showTasks&&<button className="btn" disabled={state.loading} onClick={state.refresh} title="重新读取已安装的静态报告，不启动采集任务"><RefreshCw size={15}/>刷新页面</button>}<ThemeSwitch/></div></header><div className="content app-content">
 {ready&&intelligence&&<section className="panel table-panel" aria-label="AI 情报工作区"><div className="toolbar"><div className="tabs"><button type="button" className={view==='report'?'active':''} aria-pressed={view==='report'} onClick={()=>{if(view!=='report'){setView('report');state.refresh();}}}>情报报告</button><button type="button" className={showTasks?'active':''} aria-pressed={showTasks} onClick={()=>setView('tasks')}>任务与每日调度</button></div></div><p className="table-footer">{showTasks?'手动刷新、任务收据和每日授权。授权与 Worker 进程独立。':'当前已保存报告。执行采集请进入任务与每日调度。'}</p></section>}
 {state.loading?<div aria-label="加载应用" aria-busy="true" className="plugin-skeleton"><div/><div/><div/></div>:state.error?<section className="panel"><h1>应用状态暂不可用</h1><p>请刷新页面，检查本机服务。</p><Link href="/plugins" className="btn">插件管理</Link></section>:!app?<section className="panel"><h1>应用未启用或不可用</h1><p>请确认已安装、已启用且依赖满足。安装引导和启停操作集中在插件管理。</p><Link className="btn" href="/plugins">插件管理</Link></section>:!ready?<section className="panel"><h1>{name}</h1><p role="alert">独立页面服务不可用或存储不匹配。请使用 pnpm dev / pnpm start 启动匹配的本机服务。</p><Link href="/plugins" className="btn">检查服务</Link></section>:showTasks?<KernelTasks/>:<iframe key={id} className="app-workspace-frame" title={name+' 应用页面'} sandbox="" referrerPolicy="no-referrer" src={staticPluginHref(id)}/>}
 </div></main></div>;
}
