'use client';
import { usePluginWorkspace } from '@/src/features/plugin-management/hooks/use-plugin-workspace';
import {enabledPluginApps} from '@/src/modules/plugin-apps';
import {IntelligenceProduct} from '@/plugins/ai-intelligence/ui';
export default function IntelligenceHistoryPage(){
 const state=usePluginWorkspace();
 if(state.loading)return <div className="plugin-skeleton" aria-label="加载应用" aria-busy="true"><div/><div/><div/></div>;
 if(state.error)return <section className="panel"><p role="alert">应用状态暂不可用。</p><button className="btn" onClick={state.refresh}>重新检查</button></section>;
 if(!enabledPluginApps(state.snapshot).some(s=>s.manifest.id==='ai.intelligence'))return <section className="panel"><h2>应用未启用或不可用</h2><p>请在插件管理中启用 AI 情报。</p></section>;
 return <IntelligenceProduct/>;
}
