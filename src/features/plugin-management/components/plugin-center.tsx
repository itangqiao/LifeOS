'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Search, Upload, ChevronRight } from 'lucide-react';
import { ProductSidebar } from '@/src/shell/components/product-shell';
import { ProductSkeleton, ProductStatus, ProductTabs } from '@/src/components/product-ui';
import { AppInstallGuide } from './app-install-guide';
import { usePluginLifecycle } from '../hooks/use-plugin-lifecycle';
import UnifiedCatalog from './unified-catalog';

const kindLabel = { native: '静态原生', composite: '组合模块', service: '服务', tool: '工具' };
const managementTabs = [
  { id: 'manage', label: '已安装' },
  { id: 'catalog', label: '插件目录' },
  { id: 'updates', label: '可用更新' },
] as const;
export default function PluginCenter() {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'manage' | 'catalog' | 'updates'>('manage');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled' | 'blocked'>('all');
  const [detailId, setDetailId] = useState<string | null>(null);
  useEffect(() => {
    if (['#install-guide', '#install-local-plugin'].includes(window.location.hash)) setActiveTab('catalog');
  }, []);
  function showInstalled() {
    setQuery('');
    setStatusFilter('all');
    setActiveTab('manage');
  }
  const { center, builtins, refreshCatalog, installBuiltin, upgradeBuiltin, toggle, local, removal } =
    usePluginLifecycle(showInstalled);
  const {
    plugins, loading, busy, error, notice, activation, statusError, health,
    view, setView, openView, locked, stateLocked, refresh,
  } = center;
  const { input, file, preview, existing, selectFile, clearFile, inspect, install } = local;
  const {
    plan, stalePlan, stage, setStage, data, setData, confirmation, setConfirmation,
    scope, begin, uninstall, cancelRemoval,
  } = removal;
  const update = builtins.catalog?.previews.find((item) => item.canUpgrade);
  const currentToken = activation?.token;
  const statuses = new Map(activation?.statuses.map((s) => [s.manifest.id, s]) ?? []);
  const enabledCount = activation?.statuses.filter((s) => s.effective).length;
  const blockedCount = activation?.statuses.filter((s) => s.desiredEnabled && !s.effective).length;
  const filtered = plugins.filter((m) => {
    const s = statuses.get(m.id);
    return (
      (m.name + ' ' + m.id).toLowerCase().includes(query.trim().toLowerCase()) &&
      (statusFilter === 'all' ||
        !activation ||
        (statusFilter === 'enabled' && s?.effective) ||
        (statusFilter === 'disabled' && s && !s.desiredEnabled) ||
        (statusFilter === 'blocked' && s?.desiredEnabled && !s.effective))
    );
  });
  const installation = (
    <>
      <section id="install-local-plugin" className="panel plugin-upload">
        <h2>安装本地插件</h2>
        <p className="muted">选择本机生成或可信来源的安装包。安装后默认停用；启用即可打开业务页面。</p>
        <div className="plugin-controls">
          <label className="plugin-file">
            <Upload size={18} />
            <span>选择 .lifeos-plugin 文件</span>
            <input
              ref={input}
              type="file"
              accept=".lifeos-plugin"
              disabled={locked || !!plan}
              onChange={(e) => selectFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <button className="btn" disabled={!file || locked || !!plan} onClick={inspect}>
            检查安装包
          </button>
        </div>
        {preview && (
          <div className="plugin-preview">
            <strong>
              {preview.manifest.name} · {preview.manifest.version}
            </strong>
            <p className="muted">
              {preview.manifest.id} · {kindLabel[preview.manifest.kind]} · {preview.files} 个文件 ·{' '}
              {preview.bytes} 字节
            </p>
            <p>
              父模块：{preview.manifest.parent ?? '无'}；依赖：
              {preview.manifest.dependencies.map((d) => d.id + '@' + d.version).join('、') || '无'}
            </p>
            <p>请求能力：{preview.manifest.capabilities.join('、') || '无'}</p>
            <p>
              业务资源：
              {preview.manifest.resources
                .filter((r) => r.retention === 'business')
                .map((r) => r.kind + ':' + r.key)
                .join('、') || '无'}
            </p>
            {existing && (
              <p role="status">
                列表中已有 {existing.id}（{existing.version}），请核对版本。为避免重复安装，已保留所选文件。
              </p>
            )}
            <button className="btn primary" disabled={stateLocked || !!plan || !!existing} onClick={install}>
              确认安装文件
            </button>{' '}
            <button className="btn" disabled={locked} onClick={clearFile}>
              取消
            </button>
          </div>
        )}
      </section>
      <div id="install-guide">
        <AppInstallGuide
          snapshot={activation}
          builtins={builtins}
          mode="install"
          onManage={showInstalled}
          onInstallBuiltin={(id) => void installBuiltin(id)}
          busy={stateLocked || !!plan}
        />
      </div>
    </>
  );
 return <div className="shell"><ProductSidebar snapshot={activation} pending={loading} page="插件管理"/>
 <main className="main"><header className="topbar"><div><Link href="/" className="muted">工作台</Link><ChevronRight size={14}/><strong>插件管理</strong></div><span className="local-label">本地实例</span></header>
 <div className="content plugin-manager-compact">
 <div className="manager-heading"><div className="manager-summary" aria-label="插件状态概览"><span>已安装 <strong>{activation?plugins.length:'—'}</strong></span><span>已启用 <strong>{enabledCount??'—'}</strong></span><span>依赖暂停 <strong>{blockedCount??'—'}</strong></span><span>已停用 <strong>{activation?plugins.length-(enabledCount??0)-(blockedCount??0):'—'}</strong></span></div><details className="manager-help"><summary>高级管理</summary><div className="actions"><Link className="btn" href="/?page=settings&amp;section=services">服务管理</Link><Link className="btn" href="/?page=settings&amp;section=managed">动态工具</Link><Link className="btn" href="/?page=settings&amp;section=approvals">权限审批</Link><Link className="btn" href="/?page=settings&amp;section=delivery">交付协调</Link><Link className="btn" href="/?page=audit&amp;section=runs">运行记录</Link><Link className="btn" href="/?page=audit&amp;section=removal">卸载事务</Link><Link className="btn" href="/?page=audit&amp;section=tasks">业务任务</Link></div><p className="muted">仅可信本机使用。安装包完整性校验不代表发布者可信。</p></details></div>
 {statusError&&<div role="alert" className="alert error">插件状态暂不可用，应用入口已隐藏；请在服务恢复后点击刷新列表。{activeTab!=='manage'&&<button className="btn" disabled={locked} onClick={refresh}>刷新列表</button>}</div>}{busy&&<p role="status" className="plugin-working">{busy}…</p>}{error&&!plan&&<div role="alert" className="alert error">{error}</div>}{notice&&<div role="status" className="alert success">{notice}</div>}
 <ProductTabs items={managementTabs} value={activeTab} onChange={tab=>{if(tab!=='catalog')clearFile();setView(null);setActiveTab(tab);}} disabled={!!plan||locked} label="插件管理分类"/>
 {activeTab==='updates'?<AppInstallGuide snapshot={activation} builtins={builtins} mode="updates" onUpgradeBuiltin={p=>void upgradeBuiltin(p)} onRollbackBuiltin={p=>void upgradeBuiltin(p,true)} busy={stateLocked||!!plan}/>:activeTab==='catalog'?<><UnifiedCatalog builtin={builtins.catalog} refreshBuiltin={refreshCatalog} snapshot={activation} health={health} onManage={(id,source)=>{setQuery(source==='discovered'?'':id);setStatusFilter('all');if(source==='managed'){window.location.assign('/?page=settings&section=managed');}else if(source==='discovered'){document.getElementById('install-guide')?.scrollIntoView({block:'start'});}else setActiveTab('manage');}}/>{installation}</>:<>
 <section id="installed-plugins" className="panel table-panel"><div className="toolbar"><h2 className="table-title">已安装插件 ({activation?plugins.length:"—"})</h2><button className="btn" aria-label="刷新列表" disabled={locked} onClick={refresh}><RefreshCw size={15}/></button><label className="manager-filter"><span className="muted">状态</span><select aria-label="筛选插件状态" value={statusFilter} disabled={stateLocked} onChange={e=>setStatusFilter(e.target.value as typeof statusFilter)}><option value="all">全部</option><option value="enabled">已启用</option><option value="disabled">已停用</option><option value="blocked">依赖暂停</option></select></label><label className="search"><Search size={16}/><input aria-label="搜索插件" placeholder="搜索插件" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
 {loading?<ProductSkeleton label="加载插件"/>:<><p className="manager-scroll-hint muted">横向滑动查看完整状态及操作。</p><div className="table-scroll manager-table-scroll" tabIndex={0} role="region" aria-label="已安装插件表格，可横向滚动"><table className="plugin-table manager-table"><thead><tr><th>插件名称</th><th>版本</th><th>状态</th><th>操作</th></tr></thead><tbody>{filtered.map(m=><tr key={m.id}><td><strong title={m.id}>{m.name}</strong><small className="sr-only">{m.id}</small></td><td>{m.version}</td><td><ProductStatus tone={statusError?'neutral':statuses.get(m.id)?.effective?'success':statuses.get(m.id)?.desiredEnabled?'warning':'neutral'}>{statusError?'状态未知':statuses.get(m.id)?.effective?'已启用':statuses.get(m.id)?.desiredEnabled?'依赖暂停':'已停用'}</ProductStatus>{!!statuses.get(m.id)?.blockedBy.length&&<small>{statuses.get(m.id)?.blockedBy.join('、')}</small>}</td><td><div className="actions plugin-row-actions">
 {statuses.get(m.id)?.desiredEnabled
 ?<button className="btn" disabled={stateLocked||!!plan} onClick={()=>toggle(m.id,false)}>停用</button>
 :<button className="btn" disabled={stateLocked||!!plan||!!statuses.get(m.id)?.blockedBy.length} onClick={()=>toggle(m.id,true)}>启用</button>}
 <button className="btn" disabled={locked||!!plan} onClick={()=>setDetailId(m.id)}>详情</button>
 {update?.id===m.id&&update.token===currentToken&&update.installedVersion===m.version&&!statusError&&
  <button className="btn" title={m.version+' → '+update.availableVersion} disabled={stateLocked||!!plan}
   onClick={()=>void upgradeBuiltin({id:update.id,token:update.token,sha256:update.sha256})}>更新</button>}
 <button className="text-danger" disabled={stateLocked||!!plan} onClick={()=>begin(m.id)}>卸载</button>
 </div></td></tr>)}</tbody></table>{filtered.length===0&&<p className="empty">{plugins.length?'没有匹配插件':'暂无已安装插件，请查看内置插件安装引导或选择安装包。'}</p>}</div></>}
 </section>
 {detailId&&<UnifiedCatalog builtin={builtins.catalog} refreshBuiltin={refreshCatalog} key={detailId} detailId={detailId} onCloseDetail={()=>setDetailId(null)} onDeveloperPreview={!stateLocked&&!plan&&statuses.get(detailId)?.effective&&plugins.find(m=>m.id===detailId)?.entrypoints.ui?()=>void openView(detailId):undefined} snapshot={activation} health={health}/>}
{view&&<section className="panel"><div className="plugin-view-head"><h2>开发者预览 · {view.id}</h2><button className="btn" onClick={()=>setView(null)}>关闭预览</button></div><div className="tabs plugin-view-tabs"><button className={!view.rendered?'active':''} onClick={()=>setView(v=>v?{...v,rendered:false}:v)}>HTML 源码</button><button disabled={health?.state!=='ready'} className={view.rendered?'active':''} onClick={()=>setView(v=>v?{...v,rendered:true}:v)}>独立页面</button></div>{view.rendered?<><p className="muted">页面使用独立来源与沙箱；脚本、表单提交和外部子资源受限。仅预览可信内容。</p><iframe key={view.id} title="插件独立页面" className="plugin-frame" sandbox="" referrerPolicy="no-referrer" src={'http://127.0.0.1:3001/view/'+encodeURIComponent(view.id)}/></>:<><p className="muted">纯文本检查 HTML 入口。{health?.state!=='ready'?' 独立页面需启动匹配的服务（pnpm dev / pnpm start 或 pnpm plugin:serve）。':''}</p><pre className="plugin-source">{view.html}</pre></>}</section>}
  {plan && (
    <section className="panel plugin-preview removal-confirmation" aria-label="卸载确认">
      <h2>{stage === 1 ? '卸载影响检查' : '业务数据处理确认'}</h2>
      <p>
        目标：<strong>{plan.id}</strong>
      </p>
      {scope && (
        <>
          <p>{scope.program}</p>
          <p role="status">
            <strong>{scope.files}</strong>
          </p>
          <p>{scope.outside}</p>
        </>
      )}
      {stalePlan && (
        <div role="alert" className="alert error">
          插件状态已变化，请取消后重新检查卸载影响。
        </div>
      )}
      {plan.blockers.length > 0 && (
        <div role="alert" className="alert error">
          以下依赖阻止卸载：{plan.blockers.join('、')}
        </div>
      )}
      {stage === 2 && (
        <>
          <label className="radio-row">
            <input
              type="radio"
              name="data"
              checked={data === 'keep'}
              disabled={locked}
              onChange={() => {
                setData('keep');
                setConfirmation('');
              }}
            />
            保留业务数据（默认）
          </label>
          <label className="radio-row">
            <input
              type="radio"
              name="data"
              checked={data === 'purge'}
              disabled={locked}
              onChange={() => setData('purge')}
            />
            彻底删除受影响插件的专属业务文件
          </label>
          {data === 'purge' && (
            <label className="plugin-confirm">
              输入插件 ID {plan.id} 以二次确认删除
              <input
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                disabled={locked}
              />
            </label>
          )}
        </>
      )}
      {error && (
        <div role="alert" className="alert error">
          {error}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn" disabled={locked} onClick={cancelRemoval}>
          取消
        </button>
        {stage === 1 ? (
          <button
            className="btn danger"
            disabled={stateLocked || stalePlan || !!plan.blockers.length}
            onClick={() => setStage(2)}
          >
            下一步
          </button>
        ) : (
          <>
            <button className="btn" disabled={locked} onClick={() => setStage(1)}>
              返回
            </button>
            <button
              className="btn danger"
              disabled={
                stateLocked ||
                stalePlan ||
                !!plan.blockers.length ||
                (data === 'purge' && confirmation !== plan.id)
              }
              onClick={uninstall}
            >
              确认卸载
              {data === 'purge'
                ? plan.businessData.length
                  ? '并删除数据'
                  : '（无专属文件）'
                : '并保留数据'}
            </button>
          </>
        )}
      </div>
    </section>
  )}
 </>}
 </div></main></div>;
}
