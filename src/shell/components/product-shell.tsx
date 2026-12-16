'use client';
import Link from 'next/link';
import {createContext,useContext,useEffect,useState,useRef,type RefObject,type ReactNode} from 'react';
import styles from "./mobile-navigation.module.css";
import {Menu,X,Blocks,LayoutDashboard,Package,History,Settings,Sun,Moon,Monitor} from 'lucide-react';
import {PluginAppLinks} from '@/src/features/plugin-management/components/plugin-apps';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
type Theme='dark'|'light'|'system';
const ShellContext=createContext<{snapshot:ActivationSnapshot|null;setSnapshot:(s:ActivationSnapshot|null)=>void;theme:Theme;changeTheme:(t:Theme)=>void;openDrawer:RefObject<(()=>void)|null>;collapsed:boolean;toggleCollapsed:()=>void}|null>(null);
export function ProductShellProvider({children}:{children:ReactNode}){
 const openDrawer=useRef<(()=>void)|null>(null);
 const [snapshot,setSnapshot]=useState<ActivationSnapshot|null>(null),[theme,setTheme]=useState<Theme>('dark'),[collapsed,setCollapsed]=useState(false);
 useEffect(()=>{
  const media=window.matchMedia('(prefers-color-scheme: dark)');
  function sync(){let next:Theme='dark';try{const saved=localStorage.getItem('lifeos-theme');if(saved==='light'||saved==='system'||saved==='dark')next=saved;}catch{}setTheme(next);document.documentElement.dataset.theme=next==='system'?(media.matches?'dark':'light'):next;}
  sync();media.addEventListener('change',sync);window.addEventListener('storage',sync);return()=>{media.removeEventListener('change',sync);window.removeEventListener('storage',sync);};
 },[]);
 function changeTheme(next:Theme){setTheme(next);document.documentElement.dataset.theme=next==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):next;try{localStorage.setItem('lifeos-theme',next);}catch{}}
 useEffect(()=>{document.documentElement.dataset.sidebar=collapsed?'collapsed':'expanded';},[collapsed]);
 function toggleCollapsed(){
  if(window.matchMedia('(max-width: 820px)').matches){
   openDrawer.current?.();
  }
  else setCollapsed(v=>!v);
 }
 return <ShellContext.Provider value={{snapshot,setSnapshot,theme,changeTheme,collapsed,openDrawer,toggleCollapsed}}>{children}</ShellContext.Provider>;
}
export function useProductShell(){const shell=useContext(ShellContext);if(!shell)throw Error('missing product shell');return shell;}
const homeItems=[{name:'概览',href:'/',Icon:LayoutDashboard},{name:'规划目录',href:'/?page=catalog',Icon:Blocks},{name:'操作日志',href:'/?page=audit',Icon:History},{name:'系统设置',href:'/?page=settings',Icon:Settings}];
const themes=[{value:'light',label:'浅色主题',Icon:Sun},{value:'dark',label:'深色主题',Icon:Moon},{value:'system',label:'跟随系统主题',Icon:Monitor}] as const;
export function ProductSidebar({snapshot,pending=false,currentId,page}:{snapshot:ActivationSnapshot|null;pending?:boolean;currentId?:string;page?:string}){
 const shell=useProductShell(),{setSnapshot,theme,changeTheme}=shell;
 // A previous confirmed list is presentation-only during route loading.
 // The destination still uses its own fresh status and server authorization.
 useEffect(()=>{if(!pending)setSnapshot(snapshot);},[pending,snapshot,setSnapshot]);
 const visible=pending&&!snapshot?shell.snapshot:snapshot;
 function item({name,href,Icon}:typeof homeItems[number]){return <Link key={name} href={href} className={'nav-item '+(page===name?'selected':'')} aria-current={page===name?'page':undefined} aria-label={name} title={name}><Icon size={18}/><span>{name}</span></Link>;}
 const {openDrawer}=shell;
 const [open,setOpen]=useState(false);
 const drawer=useRef<HTMLDialogElement>(null);

 useEffect(()=>{
  const dialog=drawer.current;
  if(!dialog)return;
  openDrawer.current=()=>{
   dialog.showModal();
   setOpen(true);
  };
  const mobile=window.matchMedia('(max-width: 820px)');
  const resize=()=>{if(!mobile.matches)dialog?.close();};
  mobile.addEventListener('change',resize);
  return ()=>{openDrawer.current=null;mobile.removeEventListener('change',resize);};
 },[openDrawer]);
 const links=<><Link href="/" className="brand" aria-label="LifeOS 首页"><span className="brand-mark" aria-hidden="true" style={{width:38,height:38,padding:0,background:'center / 32px 32px no-repeat url("/brand/lifeos-sidebar-logomark.svg")'}}/><div className="brand-copy"><strong>LifeOS</strong></div></Link>
 <nav className="primary-navigation" aria-label="工作空间"><p className="nav-caption">工作空间</p>{item(homeItems[0])}</nav>
 <PluginAppLinks snapshot={visible} currentId={currentId} pending={pending&&!visible}/>
 <nav className="management-navigation" aria-label="管理"><p className="nav-caption">管理</p><Link href="/plugins" aria-label="插件管理" title="插件管理" className={'nav-item '+(page==='插件管理'?'selected':'')} aria-current={page==='插件管理'?'page':undefined}><Package size={18}/><span>插件管理</span></Link>{homeItems.slice(1).map(item)}</nav>
 <div className="sidebar-end"><div className="theme-choices" role="radiogroup" aria-label="主题">{themes.map(({value,label,Icon})=><label key={value} className="theme-choice" title={label}><input type="radio" name="lifeos-theme" aria-label={label} checked={theme===value} onChange={()=>changeTheme(value)}/><Icon size={18} aria-hidden="true"/></label>)}</div></div></>;
 return <aside className="sidebar">
  {(currentId || page==='插件管理') && <button type="button" className={styles.menu} aria-label="打开导航菜单" aria-haspopup="dialog" aria-expanded={open} onClick={shell.toggleCollapsed}><Menu size={19}/>菜单</button>}
  {!open && links}
  <dialog ref={drawer} className={styles.drawer} aria-label="工作台导航"
   onClose={event=>{if(!event.currentTarget.open)setOpen(false);}}
   onClick={event=>{
    if(event.target===event.currentTarget || (event.target instanceof Element && event.target.closest('a[href]'))) event.currentTarget.close();
   }}>
   <div className={styles.body}>
    <button type="button" className={styles.close} aria-label="关闭导航菜单" onClick={()=>drawer.current?.close()}><X size={20}/></button>
    {open && links}
   </div>
  </dialog>
 </aside>;
}
