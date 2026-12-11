'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {Activity,Inbox,Users,CalendarDays} from 'lucide-react';
import type {AppWorkspaceState} from './plugin-apps';
import {enabledPluginApps} from '@/src/modules/plugin-apps';
import type {KernelTaskSnapshot} from '@/src/supervisor/kernel-intelligence-task';
import type {IntelligenceInboxView} from '@/src/supervisor/intelligence-inbox-view';
import type {FamilyArchiveSnapshot} from '@/src/supervisor/family-archive-host';
import type {ProductResult} from '@/plugins/network-diagnostics/src/product-probe';
import {ProductSkeleton} from './product-ui';

type Read<T>={value:T|null;error:boolean};
function useDashboardRead<T>(url:string|null,revision:number):Read<T>{
 const [data,setData]=useState<Read<T>>({value:null,error:false});
 useEffect(()=>{
  setData({value:null,error:false});if(!url)return;
  let alive=true,busy=false;let controller:AbortController|undefined;
  async function read(){
   if(!alive||busy||!url)return;busy=true;controller=new AbortController();
   const timeout=setTimeout(()=>controller?.abort(),5000);
   try{const r=await fetch(url,{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('read failed');const value=await r.json() as T;if(alive)setData({value,error:false});}
   catch{if(alive)setData({value:null,error:true});}
   finally{clearTimeout(timeout);busy=false;}
  }
  void read();const timer=setInterval(()=>void read(),10000);
  return()=>{alive=false;controller?.abort();clearInterval(timer);};
 },[url,revision]);
 return url?data:{value:null,error:false};
}
const chinaTime=(date:string)=>new Date(date).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
const beijingDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
function Intelligence({revision}:{revision:number}){
 const inbox=useDashboardRead<IntelligenceInboxView>('/api/intelligence-inbox',revision),tasks=useDashboardRead<KernelTaskSnapshot>('/api/kernel-tasks',revision);
 const day=beijingDay(),rows=inbox.value?.rows??[],today=rows.filter(r=>r.day===day);
 const daily=tasks.value?.records.find(r=>r.state==='succeeded'&&r.daily?.day===day);
 const summary=daily?.state==='succeeded'?daily.daily:undefined;
 const days=Array.from({length:7},(_,i)=>new Date(Date.parse(day+'T00:00:00Z')-(6-i)*86400000).toISOString().slice(0,10));
 const counts=days.map(d=>rows.filter(r=>r.day===d).length),max=Math.max(1,...counts);
 const recent=[...rows].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).slice(0,4);
 return <section className="panel home-widget" aria-label="今日情报"><div className="home-widget-head"><h2><Inbox size={19}/> 今日情报</h2><Link href="/apps/ai.intelligence/inbox">收件箱 ›</Link></div>
 <div className="home-metrics"><div><small>今日入箱</small><strong>{inbox.value?.initialized?today.length:'—'}</strong></div><div><small>日报采集</small><strong>{summary?summary.successes+'/'+summary.total:'—'}</strong></div><div><small>待确认任务</small><strong>{tasks.value?tasks.value.unconfirmed:'—'}</strong></div></div>
 <p className="muted home-note">{tasks.error?'任务记录读取失败':!tasks.value?'读取日报记录…':summary?summary.status==='complete'?'今日日报采集完成':'今日日报部分采集完成':'近期收据尚无今日完成日报'}{tasks.value?' · 执行中 '+tasks.value.running:''}</p>
 {inbox.error?<p role="alert" className="alert error">情报收件箱读取失败</p>:!inbox.value?<ProductSkeleton label="加载情报"/>:!inbox.value.initialized?<p className="empty">首次实际日报入箱后显示记录。</p>:<>
 <h3>近 7 日入箱记录</h3><div className="home-bars" aria-label="近七日入箱记录">{days.map((d,i)=><div key={d} className="home-bar-row"><span>{d.slice(5)}</span><div className="home-bar-track"><div style={{width:(counts[i]/max*100)+'%'}}/></div><strong>{counts[i]}</strong></div>)}</div>
 <h3>最近情报</h3>{recent.length?<div className="home-recent">{recent.map(r=><div key={r.id}><strong>{r.title}</strong><small>{r.source} · {r.day}</small></div>)}</div>:<p className="empty">暂无已入箱情报。</p>}</>}
 </section>;
}
type NetworkReceipt={id:string;state:string;result?:ProductResult};
const taskKey='lifeos.network.current-task.v1',taskIdPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const networkLabels:Record<string,string>={preview:'尚未确认执行',running:'检测执行中','cancel-requested':'已请求取消',cancelled:'已取消',unconfirmed:'结果未确认',completed:'采集已返回',partial:'部分采集异常',failed:'采集失败'};
function Network({revision}:{revision:number}){
 const [id,setId]=useState<string|null>(null),[ready,setReady]=useState(false);
 useEffect(()=>{try{const saved=sessionStorage.getItem(taskKey);setId(saved&&taskIdPattern.test(saved)?saved:null);}catch{setId(null);}setReady(true);},[revision]);
 const network=useDashboardRead<NetworkReceipt>(id?'/api/network-task?id='+encodeURIComponent(id):null,revision);
 const receipt=network.value?.id===id?network.value:null,report=receipt?.result?.report;
 return <section className="panel home-widget" aria-label="网络连接"><div className="home-widget-head"><h2><Activity size={19}/> 网络连接</h2><Link href="/apps/network.diagnostics">查看检测 ›</Link></div>
 <p className="muted home-note">当前标签页跟踪的检测收据 · {report?chinaTime(report.checkedAt):'尚无可显示的检测时间'}</p>
 {!ready?<ProductSkeleton label="加载网络记录"/>:!id?<p className="empty">当前标签页暂无检测记录。</p>:network.error?<p role="alert" className="alert error">检测收据读取失败</p>:!receipt?<ProductSkeleton label="加载检测收据"/>:<>
 <p>{networkLabels[receipt.state]??'状态未确认'}</p>{report?<div className="home-network-rows">{report.families.map(f=><div key={f.family}><strong>IPv{f.family}</strong><span className={'home-observation '+(f.tls.status==='ok'?'observed':'')}>{f.tls.status==='ok'?'TLS 成功':f.tls.status==='failed'?'TLS 失败':'TLS 未确认'}</span><strong>{f.tls.status==='ok'?f.tls.elapsedMs+' ms':'—'}</strong></div>)}</div>:<p className="empty">尚无已返回的探测证据。</p>}
 </>}
 <p className="muted home-note">TLS 探测耗时为单次历史观测。</p></section>;
}
function Family({revision}:{revision:number}){
 const archive=useDashboardRead<FamilyArchiveSnapshot>('/api/family-archive',revision),family=archive.value?.family;
 return <section className="panel home-widget" aria-label="家谱档案"><div className="home-widget-head"><h2><Users size={19}/> 家谱档案</h2><Link href="/apps/family.graph">查看家谱 ›</Link></div>
 {archive.error?<p role="alert" className="alert error">家谱档案读取失败</p>:!archive.value?<ProductSkeleton label="加载家谱"/>:!family?<p className="empty">尚未建立个人家谱档案。</p>:<div className="home-metrics"><div><small>成员</small><strong>{family.people.length}</strong></div><div><small>关系</small><strong>{family.links.length}</strong></div></div>}
 <p className="muted home-note">仅展示私有档案统计。</p></section>;
}
export default function HomeDashboard({state,revision}:{state:AppWorkspaceState;revision:number}){
 const apps=enabledPluginApps(state.snapshot),has=(id:string)=>apps.some(a=>a.manifest.id===id);
 const ai=has('ai.intelligence'),network=has('network.diagnostics'),family=has('family.graph');
 if(state.loading)return <section className="panel" aria-label="业务概览"><ProductSkeleton label="加载工作台"/></section>;
 if(state.error)return <section className="panel" aria-label="业务概览"><p role="alert" className="alert error">业务状态读取失败，请刷新后重试。</p></section>;
 return <section aria-label="业务概览" className="home-dashboard"><p className="home-date muted"><CalendarDays size={15}/> {beijingDay()} · 北京时间</p>
 {ai||network||family?<div className={'home-widget-grid '+(ai&&(network||family)?'with-intelligence':'')}>{ai&&<Intelligence revision={revision}/>}<div className="home-widget-side">{network&&<Network revision={revision}/>} {family&&<Family revision={revision}/>}</div></div>:<div className="panel"><p className="empty">暂无可显示的业务数据。</p></div>}
 </section>;
}
