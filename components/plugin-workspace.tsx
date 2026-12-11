'use client';
import Link from 'next/link';
import {ProductSidebar} from './product-shell';
import {ProductSkeleton,ProductTabs} from './product-ui';
import {useState} from 'react';
import KernelTasks from './kernel-tasks';
import IntelligenceInbox from './intelligence-inbox';
import IntelligenceProduct from './intelligence-product';
import NetworkProductWorkspace from './network-product-workspace';
import {RefreshCw,ChevronRight,ExternalLink} from 'lucide-react';
import {enabledPluginApps,staticPluginHref} from '@/src/modules/plugin-apps';
import {usePluginWorkspace} from './plugin-apps';
import styles from './plugin-workspace.module.css';

type View='report'|'history'|'tasks'|'inbox'|'network';
const intelligenceTabs=[{id:'history',label:'情报时间线'},{id:'report',label:'情报报告'},{id:'inbox',label:'收件箱'},{id:'tasks',label:'任务与每日调度'}] as const;
const networkTabs=[{id:'network',label:'交互式检测'},{id:'report',label:'网络报告'}] as const;
const descriptions:Record<View,string>={report:'当前已保存的独立报告。刷新页面仅重新读取报告。',history:'按日期、主题浏览真实日报档案、官方证据及变化候选。',tasks:'手动刷新、任务收据和每日授权。授权与 Worker 进程独立。',inbox:'查看真实本地日报入箱收据，按日期和来源筛选。',network:'选择检测类型与参数，核对服务端确认后执行；实际结果及收据保存在本机。'};
export default function PluginWorkspace({id}:{id:string}){
 const state=usePluginWorkspace();
 const [view,setView]=useState<View>('report');
 const [reportRevision,setReportRevision]=useState(0);
 const app=enabledPluginApps(state.snapshot).find(s=>s.manifest.id===id);
 const name=app?.manifest.name??'应用';
 const ready=!!app&&state.health?.state==='ready';
 const intelligence=id==='ai.intelligence',network=id==='network.diagnostics';
 const tabs:readonly {id:View;label:string}[]=intelligence?intelligenceTabs:network?networkTabs:[];
 const current=tabs.some(t=>t.id===view)?view:'report';
 const showReport=current==='report';
 function refreshReport(){setReportRevision(n=>n+1);state.refresh();}
 function changeView(next:View){if(next===current)return;setView(next);if(next==='report')refreshReport();}
 return <div className="shell"><ProductSidebar snapshot={state.snapshot} currentId={id}/><main className="main app-workspace">
 <header className={'topbar '+styles.header}><div className={styles.breadcrumb}><Link href="/" className="muted">工作台</Link><ChevronRight size={14}/><strong title={name}>{name}</strong></div><div className={'app-workspace-actions '+styles.actions}>{ready&&showReport&&<a className="btn" href={staticPluginHref(id)} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>新标签查看</a>}{showReport&&<button className="btn" disabled={state.loading} onClick={refreshReport} title="重新读取已安装的静态报告，不启动采集任务"><RefreshCw size={15}/>刷新页面</button>}</div></header>
 <div className={'content app-content '+styles.content}>
 {app&&tabs.length>0&&<section className="panel table-panel" aria-label={intelligence?'AI 情报工作区':'网络诊断工作区'}><div className="toolbar"><ProductTabs items={tabs} value={current} onChange={changeView} label="业务视图"/></div><p className="table-footer">{descriptions[current]}</p></section>}
 {state.loading?<ProductSkeleton label="加载应用"/>:state.error?<section className="panel"><h1>应用状态暂不可用</h1><p>请刷新页面，检查本机服务。</p><Link href="/plugins" className="btn">插件管理</Link></section>:!app?<section className="panel"><h1>应用未启用或不可用</h1><p>请确认已安装、已启用且依赖满足。安装引导和启停操作集中在插件管理。</p><Link className="btn" href="/plugins">插件管理</Link></section>:current==='tasks'?<KernelTasks/>:current==='inbox'?<IntelligenceInbox/>:current==='history'?<IntelligenceProduct/>:current==='network'?<NetworkProductWorkspace/>:!ready?<section className="panel"><h1>{name}</h1><p role="alert">独立页面服务不可用或存储不匹配。请使用 pnpm dev / pnpm start 启动匹配的本机服务。</p><Link href="/plugins" className="btn">检查服务</Link></section>:<iframe key={id+':'+reportRevision} className="app-workspace-frame" title={name+' 应用页面'} sandbox="" referrerPolicy="no-referrer" src={staticPluginHref(id)}/>}
 </div></main></div>;
}
