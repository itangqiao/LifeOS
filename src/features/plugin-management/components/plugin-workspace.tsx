'use client';
import {BuiltinUi,hasBuiltinUi} from '@/src/builtin-ui/host';
import Link from 'next/link';
import {ProductSidebar} from '@/src/shell/components/product-shell';
import {useState} from 'react';
import styles from './plugin-workspace.module.css';
import KernelTasks from './kernel-tasks';
import {IntelligenceInbox, IntelligenceProduct} from '@/plugins/ai-intelligence/ui';
import {NetworkProductWorkspace} from '@/plugins/network-diagnostics/ui';
import {WebDeckEntry} from '@/plugins/webdeck/ui';
import {probeWebdeck} from '@/src/modules/webdeck-readiness';
import {WEBDECK_ID} from '@/src/modules/webdeck-entry';
import {FamilyProductWorkspace} from '@/plugins/family-graph/ui';
import {Blocks,LayoutDashboard,Package,RefreshCw,ChevronRight,ExternalLink} from 'lucide-react';
import {enabledPluginApps,staticPluginHref} from '@/src/modules/plugin-apps';
import { usePluginWorkspace } from '../hooks/use-plugin-workspace';
export default function PluginWorkspace({id}:{id:string}){
 const state=usePluginWorkspace();
 const [view,setView]=useState<'report'|'tasks'|'inbox'|'diagnose'|'history'|'family'>(id==='family.graph'?'family':id==='network.diagnostics'?'diagnose':'report');
 const [reportRevision,setReportRevision]=useState(0);
 function refreshReport(){setReportRevision(n=>n+1);state.refresh();}
 const app=enabledPluginApps(state.snapshot).find(s=>s.manifest.id===id);
 const name=app?.manifest.name??'应用';
 const ready=!!app&&state.health?.state==='ready';
 const intelligence=id==='ai.intelligence';
 const showTasks=intelligence&&view==='tasks';
 const showInbox=intelligence&&view==='inbox';
 const network=id==='network.diagnostics';
 const showDiagnose=network&&view==='diagnose';
 const showHistory=intelligence&&view==='history';
 const family=id==='family.graph';
 const showFamily=family&&view==='family';
 const webdeck=id===WEBDECK_ID;
 const builtin=hasBuiltinUi(id);
 const showReport=!builtin&&!webdeck&&!showTasks&&!showInbox&&!showDiagnose&&!showHistory&&!showFamily;
 return <div className="shell"><ProductSidebar snapshot={state.snapshot} pending={state.loading} currentId={id}/><main className="main app-workspace"><header className={'topbar '+styles.header}><div className={styles.breadcrumb}><Link href="/" className="muted">工作台</Link><ChevronRight size={14}/><strong title={name}>{name}</strong></div><div className={'app-workspace-actions '+styles.actions}>{ready&&showReport&&<a className="btn" href={staticPluginHref(id)} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>新标签查看</a>}{showReport&&<button className="btn" disabled={state.loading} onClick={refreshReport} title="重新读取已安装的静态报告，不启动采集任务"><RefreshCw size={15}/>刷新页面</button>}</div></header><div className="content app-content">
 {app&&intelligence&&<section className={'panel table-panel '+styles.views} aria-label="AI 情报工作区"><div className="toolbar"><div className="tabs"><button type="button" className={view==='report'?'active':''} aria-pressed={view==='report'} onClick={()=>{if(view!=='report'){setView('report');refreshReport();}}}>情报报告</button><button type="button" className={showTasks?'active':''} aria-pressed={showTasks} onClick={()=>setView('tasks')}>任务与每日调度</button><button type="button" className={showInbox?'active':''} aria-pressed={showInbox} onClick={()=>setView('inbox')}>收件箱</button><button type="button" className={showHistory?'active':''} aria-pressed={showHistory} onClick={()=>setView('history')}>历史与日报</button></div></div><p className="table-footer">{showTasks?'手动刷新、任务收据和每日授权。授权与 Worker 进程独立。':showInbox?'查看真实本地日报入箱收据，按日期和来源筛选。':showHistory?'查看本地历史档案、每日情报与官方证据。':'当前已保存报告。执行采集请进入任务与每日调度。'}</p></section>}
 {app&&network&&<section className={'panel table-panel '+styles.views+' '+styles.networkViews} aria-label="网络诊断工作区"><div className="toolbar"><div className="tabs"><button type="button" className={showDiagnose?'active':''} aria-pressed={showDiagnose} onClick={()=>setView('diagnose')}>实时诊断</button><button type="button" className={showReport?'active':''} aria-pressed={showReport} onClick={()=>{if(!showReport){setView('report');refreshReport();}}}>已保存报告</button></div></div>{!showDiagnose&&<p className="table-footer">已安装的报告快照；执行新的检测请进入实时诊断。</p>}</section>}
 {app&&family&&<section className={'panel table-panel '+styles.views} aria-label="亲属图谱工作区"><div className="toolbar"><div className="tabs"><button type="button" className={showFamily?'active':''} aria-pressed={showFamily} onClick={()=>setView('family')}>家族辈分谱</button><button type="button" className={showReport?'active':''} aria-pressed={showReport} onClick={()=>{if(!showReport){setView('report');refreshReport();}}}>已保存报告</button></div></div><p className="table-footer">{showFamily?'本机私有家谱；显式创建、预检并确认保存。':'安装包中的独立静态报告快照。'}</p></section>}
 {state.loading?<div aria-label="加载应用" aria-busy="true" className="plugin-skeleton"><div/><div/><div/></div>:state.error?<section className="panel"><h1>应用状态暂不可用</h1><p>请检查本机服务后重试。</p><button type="button" className="btn" onClick={state.refresh}>重新读取应用状态</button><Link href="/plugins" className="btn">插件管理</Link></section>:!app?<section className="panel"><h1>应用未启用或不可用</h1><p>请确认已安装、已启用且依赖满足。安装引导和启停操作集中在插件管理。</p><Link className="btn" href="/plugins">插件管理</Link></section>:builtin?<BuiltinUi key={app.activationRevision??id} activationRevision={app.activationRevision}/>:webdeck?<WebDeckEntry probe={probeWebdeck}/>:showTasks?<KernelTasks/>:showInbox?<IntelligenceInbox/>:showHistory?<IntelligenceProduct/>:showDiagnose?<NetworkProductWorkspace/>:showFamily?<FamilyProductWorkspace/>:!ready?<section className="panel"><h1>{name}</h1><p role="alert">独立页面服务不可用或存储不匹配。请使用 pnpm dev / pnpm start 启动匹配的本机服务。</p><Link href="/plugins" className="btn">检查服务</Link></section>:<iframe key={id+':'+reportRevision} className="app-workspace-frame" title={name+' 应用页面'} sandbox="" referrerPolicy="no-referrer" src={staticPluginHref(id)}/>}
 </div></main></div>;
}
