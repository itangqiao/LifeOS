'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {Blocks,LayoutDashboard,Package,History,Settings,Sun,Moon,Monitor} from 'lucide-react';
import {PluginAppLinks} from './plugin-apps';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
export function ProductSidebar({snapshot,currentId,page,onPage}:{snapshot:ActivationSnapshot|null;currentId?:string;page?:string;onPage?:(page:string)=>void}){
 const [theme,setTheme]=useState<'dark'|'light'|'system'>('dark');
 useEffect(()=>{
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  function sync(){let next:'dark'|'light'|'system'='dark';try{const saved=localStorage.getItem('lifeos-theme');if(saved==='light'||saved==='system'||saved==='dark')next=saved;}catch{}setTheme(next);document.documentElement.dataset.theme=next==='system'?(media.matches?'dark':'light'):next;}
  sync();media.addEventListener('change',sync);window.addEventListener('storage',sync);return()=>{media.removeEventListener('change',sync);window.removeEventListener('storage',sync);};
 },[]);
 function changeTheme(next:'dark'|'light'|'system'){setTheme(next);document.documentElement.dataset.theme=next==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):next;try{localStorage.setItem('lifeos-theme',next);}catch{}}
 function item(name:string,Icon:typeof LayoutDashboard){return <button key={name} type="button" className={'nav-item '+(page===name?'selected':'')} aria-current={page===name?'page':undefined} aria-label={name} title={name} onClick={()=>onPage?.(name)}><Icon size={18}/><span>{name}</span></button>;}
 return <aside className="sidebar"><Link href="/" className="brand" aria-label="LifeOS 首页"><span className="brand-mark"><Blocks size={22}/></span><div className="brand-copy"><strong>LifeOS</strong><small>个人工作台</small></div></Link>
 <nav className="primary-navigation" aria-label="工作空间"><p className="nav-caption">工作空间</p>{onPage?item('概览',LayoutDashboard):<Link href="/" className="nav-item" title="工作台" aria-label="工作台"><LayoutDashboard size={18}/><span>概览</span></Link>}</nav>
 <PluginAppLinks snapshot={snapshot} currentId={currentId}/>
 <nav className="management-navigation" aria-label="管理"><p className="nav-caption">管理</p><Link href="/plugins" aria-label="插件管理" title="插件管理" className={'nav-item '+(page==='插件管理'?'selected':'')} aria-current={page==='插件管理'?'page':undefined}><Package size={18}/><span>插件管理</span></Link>{onPage&&<>{item('规划目录',Blocks)}{item('操作日志',History)}{item('系统设置',Settings)}</>}</nav>
 <div className="sidebar-end"><button type="button" className="nav-item theme-toggle" aria-label={theme==='dark'?'切换浅色主题':'切换深色主题'} title={theme==='dark'?'切换浅色主题':'切换深色主题'} onClick={()=>changeTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}<span>{theme==='dark'?'浅色主题':'深色主题'}</span></button><button type="button" className="nav-item theme-toggle" aria-label="跟随系统主题" aria-pressed={theme==='system'} title="跟随系统主题" onClick={()=>changeTheme('system')}><Monitor size={18}/><span>跟随系统</span></button><div className="sidebar-bottom">本地实例 · LifeOS</div></div></aside>;
}
