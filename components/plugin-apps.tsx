'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {AppWindow,Package,RefreshCw} from 'lucide-react';
import {AppInstallGuide} from './app-install-guide';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
import type {ServiceHealth} from '@/src/supervisor/service-health';
import {enabledPluginApps,pluginAppHref} from '@/src/modules/plugin-apps';
export type AppWorkspaceState={snapshot:ActivationSnapshot|null;health:ServiceHealth|null;loading:boolean;error:boolean};
const initial:AppWorkspaceState={snapshot:null,health:null,loading:true,error:false};
async function json<T>(url:string,signal:AbortSignal):Promise<T>{
 const res=await fetch(url,{cache:'no-store',signal});if(!res.ok)throw Error('workspace unavailable');return res.json() as Promise<T>;
}
/** Poll while mounted, recheck on focus; only one request pair in flight.
 * A failed status read removes entries rather than serving stale eligibility. */
export function usePluginWorkspace(){
 const [state,setState]=useState<AppWorkspaceState>(initial);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  let active=true,busy=false;let controller:AbortController|undefined;
  const refresh=async()=>{
   if(!active||busy)return;busy=true;controller=new AbortController();
   const timeout=setTimeout(()=>controller?.abort(),5000);
   try{
    const [snapshot,health]=await Promise.all([json<ActivationSnapshot>('/api/plugins',controller.signal),json<ServiceHealth>('/api/plugins?health=static',controller.signal)]);
    if(active)setState({snapshot,health,loading:false,error:false});
   }catch{if(active)setState({snapshot:null,health:null,loading:false,error:true});}
   finally{clearTimeout(timeout);busy=false;}
  };
  void refresh();const timer=setInterval(()=>void refresh(),3000);
  const focus=()=>void refresh();window.addEventListener('focus',focus);
  return()=>{active=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',focus);};
 },[revision]);
 return {...state,refresh:()=>{setState(initial);setRevision(n=>n+1);}};
}
export function PluginAppLinks({snapshot,currentId}:{snapshot:ActivationSnapshot|null;currentId?:string}){
 const apps=enabledPluginApps(snapshot);
 return <nav aria-label="已启用应用" className="app-navigation"><p className="nav-caption">已启用应用</p>{apps.map(({manifest:m})=><Link key={m.id} href={pluginAppHref(m.id)} className={'nav-item '+(currentId===m.id?'selected':'')} aria-current={currentId===m.id?'page':undefined} aria-label={m.name} title={m.name}><AppWindow size={18}/><span>{m.name}</span></Link>)}{!apps.length&&<p className="nav-caption app-nav-empty">暂无已启用应用</p>}</nav>;
}
export function PluginAppOverview({state}:{state:AppWorkspaceState&{refresh:()=>void}}){
 const apps=enabledPluginApps(state.snapshot);
 return <section className="panel" aria-label="我的应用"><div className="plugin-view-head"><h2>我的应用</h2><button className="btn" onClick={state.refresh}><RefreshCw size={15}/>刷新应用</button></div>
 {state.loading?<div aria-label="加载应用" aria-busy="true" className="plugin-skeleton"><div/><div/></div>:state.error?<div role="alert" className="alert error">应用状态读取失败，请刷新后重试。</div>:apps.length?<div className="app-grid">{apps.map(({manifest:m})=><Link className="app-tile" href={pluginAppHref(m.id)} key={m.id}><span className="module-icon"><AppWindow size={22}/></span><div><strong>{m.name}</strong><small>{m.version} · 静态应用</small></div></Link>)}</div>:<p className="muted">请在插件管理中安装并启用应用，应用入口会显示在这里。</p>}
 <Link className="btn" href="/plugins"><Package size={16}/>管理插件</Link></section>;
}
export function PluginSetupOverview({snapshot}:{snapshot:ActivationSnapshot|null}){return <AppInstallGuide snapshot={snapshot}/>;
}
