'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {AppWindow,BookOpen,Package,RefreshCw,Rss,Network,Users,ChevronRight,Bookmark} from 'lucide-react';
import type {KernelTaskSnapshot} from '@/src/supervisor/kernel-intelligence-task';
import {AppInstallGuide} from './app-install-guide';
import {ProductSkeleton,ProductStatus} from './product-ui';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
import type {ServiceHealth} from '@/src/supervisor/service-health';
import {WEBDECK_ID} from '@/src/modules/webdeck-entry';
import {enabledPluginApps,pluginAppHref,businessAppRecipes,businessAppState} from '@/src/modules/plugin-apps';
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
    const [snapshot,health]=await Promise.all([json<ActivationSnapshot>('/api/plugins',controller.signal),json<ServiceHealth>('/api/plugins?health=static',controller.signal).catch(()=>null)]);
    if(!Array.isArray(snapshot?.statuses))throw Error('invalid workspace response');
    if(active)setState({snapshot,health,loading:false,error:false});
   }catch{if(active)setState({snapshot:null,health:null,loading:false,error:true});}
   finally{clearTimeout(timeout);busy=false;}
  };
  void refresh();const timer=setInterval(()=>void refresh(),3000);
  const focus=()=>void refresh();window.addEventListener('focus',focus);
  return()=>{active=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',focus);};
 },[revision]);
 return {...state,refresh:()=>{if(state.loading)return;setState(previous=>({...previous,loading:true}));setRevision(n=>n+1);}};
}
export function PluginAppLinks({snapshot,currentId,pending=false}:{snapshot:ActivationSnapshot|null;currentId?:string;pending?:boolean}){
 const enabled=enabledPluginApps(snapshot);
 const apps=[...enabled.filter(a=>a.manifest.id!==WEBDECK_ID),...enabled.filter(a=>a.manifest.id===WEBDECK_ID)];
 return <nav aria-label="已启用应用" className="app-navigation"><p className="nav-caption">应用</p>{apps.map(({manifest:m})=>{const Icon=appIcons[m.id as keyof typeof appIcons]??AppWindow;return <Link key={m.id} href={pluginAppHref(m.id)} className={'nav-item '+(currentId===m.id?'selected':'')} aria-current={currentId===m.id?'page':undefined} aria-label={m.name} title={m.name}><Icon size={18}/><span>{m.name}</span></Link>})}{!apps.length&&<p className="nav-caption app-nav-empty">{pending?'正在读取应用…':snapshot?'暂无已启用应用':'应用列表读取失败'}</p>}</nav>;
}
const appIcons={ 'knowledge.reading':BookOpen, 'ai.intelligence':Rss, 'network.diagnostics':Network, 'family.graph':Users, 'webdeck.bookmarks':Bookmark };
const states={unknown:'状态未知',missing:'未安装',disabled:'已停用',blocked:'依赖暂停',ready:'已启用',unsupported:'入口不可用'};
function useIntelligenceSummary(enabled:boolean){
 const [result,setResult]=useState<{data:KernelTaskSnapshot|null;error:boolean}>({data:null,error:false});
 useEffect(()=>{if(!enabled)return;let alive=true,busy=false;let controller:AbortController|undefined;
 async function poll(){if(!alive||busy)return;busy=true;controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),5000);
 try{const data=await json<KernelTaskSnapshot>('/api/kernel-tasks',controller.signal);if(alive)setResult({data,error:false});}catch{if(alive)setResult({data:null,error:true});}finally{clearTimeout(timeout);busy=false;}}
 void poll();const timer=setInterval(()=>void poll(),5000);return()=>{alive=false;clearInterval(timer);controller?.abort();setResult({data:null,error:false});};
 },[enabled]);return enabled?result:{data:null,error:false};
}
export function PluginAppOverview({state}:{state:AppWorkspaceState&{refresh:()=>void}}){
 const apps=enabledPluginApps(state.snapshot);
 const aiEnabled=apps.some(a=>a.manifest.id==='ai.intelligence');
 const ai=useIntelligenceSummary(aiEnabled);
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
 const dailyRow=ai.data?.records.find(r=>r.state==='succeeded'&&r.daily?.day===day);
 const daily=dailyRow?.state==='succeeded'?dailyRow.daily:undefined;
 const attention=ai.data?ai.data.unconfirmed+ai.data.running:null;
 return <section className="panel dashboard-panel" aria-label="我的应用"><div className="plugin-view-head"><div><h2>我的应用</h2><p className="muted dashboard-date">{day} · 北京时间</p></div><button className="btn" onClick={state.refresh}><RefreshCw size={15}/>刷新应用</button></div>
 {state.loading?<ProductSkeleton label="加载应用"/>:state.error?<div role="alert" className="alert error">应用状态读取失败，请刷新后重试。</div>:<div className="business-list">{businessAppRecipes.map(recipe=>{
 const status=businessAppState(state.snapshot,recipe.id),Icon=appIcons[recipe.id],app=apps.find(a=>a.manifest.id===recipe.id);
 let detail:string=recipe.description;
 if(app&&recipe.id==='ai.intelligence')detail=ai.error?'任务记录暂不可读取':daily?'今日日报 · 采集 '+daily.successes+'/'+daily.total+' · 入箱 '+daily.published+' / 已存在 '+daily.existing:ai.data?'最近任务记录中尚无今日已完成日报':'读取情报任务记录…';
 if(app&&recipe.id==='network.diagnostics')detail='最近检测结果请进入报告查看';
 if(app&&recipe.id==='family.graph')detail='进入关系图谱与称谓查询';
 return <div className="business-row" key={recipe.id}><span className="module-icon"><Icon size={21}/></span><div className="business-copy"><strong>{recipe.name}</strong><small>{detail}</small></div><ProductStatus tone={status==='ready'?'success':status==='blocked'?'warning':'neutral'}>{states[status]}</ProductStatus>{app?<Link className="btn app-tile" href={pluginAppHref(recipe.id)} aria-label={recipe.name+' · 打开应用'}>打开<ChevronRight size={15}/></Link>:<Link className="btn" href="/plugins" aria-label={recipe.name+' · 管理插件'}>管理</Link>}</div>;
 })}{apps.filter(a=>!businessAppRecipes.some(r=>r.id===a.manifest.id)).map(({manifest:m})=><div className="business-row" key={m.id}><span className="module-icon"><AppWindow size={21}/></span><div className="business-copy"><strong>{m.name}</strong><small>{m.version}</small></div><Link className="btn app-tile" href={pluginAppHref(m.id)} aria-label={m.name+' · 打开应用'}>打开<ChevronRight size={15}/></Link></div>)}</div>}
 {!state.loading&&!state.error&&<div className="dashboard-attention"><h3>需关注</h3><p>{attention===null?'情报任务状态暂无可用数据':attention===0?'当前任务记录无未终结或未确认项':`任务记录：未终结 ${ai.data?.running} · 未确认 ${ai.data?.unconfirmed}`}</p>{state.health?.state!=='ready'&&<p>独立报告服务尚未确认就绪。</p>}</div>}
 <Link className="btn" href="/plugins"><Package size={16}/>管理插件</Link></section>;
}
export function PluginSetupOverview({snapshot}:{snapshot:ActivationSnapshot|null}){return <AppInstallGuide snapshot={snapshot}/>;
}
