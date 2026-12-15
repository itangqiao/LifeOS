'use client';
import { useCallback,useEffect,useState,useRef } from 'react';
import Link from 'next/link';
import {ProductSidebar} from '@/src/shell/components/product-shell';
import {ProductSkeleton,ProductStatus,ProductTabs} from '@/src/components/product-ui';
import {AppInstallGuide} from './app-install-guide';
import {builtinApps} from '@/src/modules/plugin-apps';
import {useBuiltinCatalog} from '../hooks/use-builtin-catalog';
import type {BuiltinPlan} from '../model/builtin-catalog';
import {useStaticServiceHealth} from '../hooks/use-static-service-health';
import UnifiedCatalog from './unified-catalog';
import { Blocks, Package, RefreshCw, Search, Upload, ChevronRight, ArrowLeft } from 'lucide-react';
import type { PluginManifest } from '@/packages/plugin-sdk/src/index';
import type { UninstallPlan, ActivationSnapshot } from '@/src/supervisor/filesystem';
import {removalNotice,removalScope} from '@/src/modules/removal-scope';
import {notifyPluginChange,onPluginChange} from '../api/workspace-change';
type Preview={manifest:PluginManifest;files:number;bytes:number;sha256:string};
type Removal={removed:string[];retained:string[];purged:string[]};
const endpoint='/api/plugins';
const errorMessage=(e:unknown)=>e instanceof Error?e.message:String(e);
async function request<T>(url:string,init?:RequestInit):Promise<T>{
 const r=await fetch(url,{cache:'no-store',...init});
 const body=await r.json();if(!r.ok)throw Error(body.error??'请求失败');return body as T;
}
async function readSnapshot(signal:AbortSignal){
 const snapshot=await request<ActivationSnapshot>(endpoint,{signal});
 if(!snapshot?.token||!Array.isArray(snapshot.plugins)||!Array.isArray(snapshot.statuses))throw Error('插件状态无效');
 return snapshot;
}
const kindLabel={native:'静态原生',composite:'组合模块',service:'服务',tool:'工具'};
const managementTabs=[{id:'manage',label:'已安装'},{id:'catalog',label:'插件目录'},{id:'updates',label:'可用更新'}] as const;
export default function PluginCenter(){
 const [plugins,setPlugins]=useState<PluginManifest[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[query,setQuery]=useState('');
 const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState<Preview|null>(null),[plan,setPlan]=useState<(UninstallPlan & {activationToken:string})|null>(null),[stage,setStage]=useState<1|2>(1),[data,setData]=useState<'keep'|'purge'>('keep'),[confirmation,setConfirmation]=useState('');
 const [activation,setActivation]=useState<ActivationSnapshot|null>(null),[view,setView]=useState<{id:string;html:string;rendered?:boolean}|null>(null);
 const [activeTab,setActiveTab]=useState<'manage'|'catalog'|'updates'>('manage');
 const builtins=useBuiltinCatalog(activation);
 const update=builtins.catalog?.previews.find(item=>item.canUpgrade);
 const currentToken=activation?.token;
 const [detailId,setDetailId]=useState<string|null>(null);
 const {health,refreshHealth}=useStaticServiceHealth();
 const [statusFilter,setStatusFilter]=useState<'all'|'enabled'|'disabled'|'blocked'>('all');
 const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(['#install-guide','#install-local-plugin'].includes(window.location.hash))setActiveTab('catalog');},[]);
 const scope=plan?removalScope(plan,stage===1?null:data):null;
 const operation=useRef(false);
 const reading=useRef<AbortController|null>(null);
 const pending=useRef(false);
 const [statusError,setStatusError]=useState(false);
 const [syncing,setSyncing]=useState(false);
 const applySnapshot=useCallback((r:ActivationSnapshot)=>{
  if(pending.current)return; // A later invalidation already requires a fresh read.
  setStatusError(false);setPlugins(r.plugins);setActivation(r);
  setView(v=>v&&r.statuses.some(s=>s.manifest.id===v.id&&s.effective)?v:null);
 },[]);
 const statusUnavailable=useCallback(()=>{setActivation(null);setView(null);setStatusError(true);},[]);
 async function load(){
  try{applySnapshot(await readSnapshot(AbortSignal.timeout(5000)));}
  catch(e){statusUnavailable();throw e;}
  if(!pending.current)void refreshHealth();
 }
 function refreshCatalog(){builtins.refresh();void refreshHealth();}
 // Collapse changes that arrive during a read or operation into one trailing
 // read. Never retry the operation, including after a lost response or 409.
 const reread=useCallback(async function reread(checkHealth=true){
  if(operation.current||reading.current){pending.current=true;return;}
  pending.current=false;
  const controller=new AbortController();
  reading.current=controller;setSyncing(true);
  const timeout=setTimeout(()=>controller.abort(),5000);
  if(checkHealth)void refreshHealth();
  try{
   const snapshot=await readSnapshot(controller.signal);
   if(reading.current===controller)applySnapshot(snapshot);
  }catch{
   if(reading.current===controller&&!pending.current)statusUnavailable();
  }finally{
   clearTimeout(timeout);
   if(reading.current===controller){
    reading.current=null;
    if(pending.current)void reread();
    else {setLoading(false);setSyncing(false);}
   }
  }
 },[applySnapshot,refreshHealth,statusUnavailable]);
 useEffect(()=>{
  void reread(false); // useStaticServiceHealth handles its own first read.
  const unsubscribe=onPluginChange(()=>void reread());
  return()=>{unsubscribe();reading.current?.abort();reading.current=null;pending.current=false;};
 },[reread]);
 useEffect(()=>{if(health?.state!=='ready')setView(v=>v?{...v,rendered:false}:v);},[health?.state]);
 async function run(label:string,task:()=>Promise<void>){
  if(operation.current||reading.current)return;
  operation.current=true;
  setBusy(label);setError('');setNotice('');
  try{await task();}
  catch(e){setError(errorMessage(e));}
  finally{
   operation.current=false;setBusy('');
   if(pending.current){setNotice('');void reread();}
  }
 }
 function clearFile(){setFile(null);setPreview(null);if(input.current)input.current.value='';}
 async function inspect(){if(!file)return;setPreview(null);await run('检查安装包',async()=>{if(file.size>12*1024*1024)throw Error('安装包超过 12 MiB');setPreview(await request<Preview>(endpoint+'?action=inspect',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file}));});}
 const existing=preview&&activation?.plugins.find(m=>m.id===preview.manifest.id);
 async function install(){
  if(!file||!preview||operation.current||plan||statusError||!activation||existing)return;
  const {id,version}=preview.manifest;
  await run('安装程序文件',async()=>{
   let receipt:{id:string;installed:boolean;restoredData:boolean}|undefined;
   let failure='';
   try{
    receipt=await request<{id:string;installed:boolean;restoredData:boolean}>(endpoint+'?action=install',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-LifeOS-Package-SHA256':preview.sha256},body:file});
   }catch(e){failure=errorMessage(e);}
   // Reconcile with a new read before allowing any retry.
   let snapshot:ActivationSnapshot;
   try{
    snapshot=await readSnapshot(AbortSignal.timeout(5000));
    applySnapshot(snapshot);
   }catch{
    statusUnavailable();
    throw Error('安装结果尚未核实，请刷新插件列表后再决定是否重试。');
   }
   const match=snapshot.plugins.find(m=>m.id===id);
   if(!match)throw Error((failure?failure+'。':'')+'最新列表未找到 '+id+'，可核对后重试。');
   if(receipt?.installed!==true||receipt.id!==id||match.version!==version)return;
   notifyPluginChange();
   clearFile();setQuery('');setStatusFilter('all');setActiveTab('manage');setNotice('已安装 '+id+(receipt.restoredData?'，已恢复保留的业务文件':'')+'；默认停用。');
   if(!pending.current)void refreshHealth();
  });
 }
 async function installBuiltin(p:BuiltinPlan){
   const entry=builtins.catalog?.previews.find(item=>item.id===p.id);
   if(!activation||statusError||plan||p.token!==activation.token||!entry||entry.installedVersion!==null||entry.sha256!==p.sha256)return;
   await run('安装内置插件',async()=>{
   const r=await request<{id:string;restoredData:boolean}>(endpoint+'?action=builtin-install',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});
   notifyPluginChange();setNotice('已安装 '+r.id+'；默认停用。'+(r.id===builtinApps.reading.id?'请启用后从侧栏打开知识精读。':'请启用后检查 LifeOS HTTPS 工作台入口。'));await load();setQuery('');setStatusFilter('all');setActiveTab('manage');
 });}
 async function upgradeBuiltin(p:BuiltinPlan,rollback=false){
   const entry=builtins.catalog?.previews.find(item=>item.id===p.id);
   if(!activation||statusError||plan||p.token!==activation.token||!entry)return;
   if(rollback?!entry.canRollback||entry.rollbackSha256!==p.sha256:!entry.canUpgrade||entry.sha256!==p.sha256)return;
   await run(rollback?'回滚内置插件注册包':'更新内置插件',async()=>{
   applySnapshot(await request<ActivationSnapshot>(endpoint+(rollback?'?action=builtin-rollback':'?action=builtin-upgrade'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)}));
   if(!pending.current)void refreshHealth();
   notifyPluginChange();setNotice('网页收藏注册包已'+(rollback?'回滚':'更新')+'；启用状态和独立业务数据保持不变。');
 });}
 async function toggle(id:string,enabled:boolean){if(!activation)return;await run(enabled?'启用插件':'停用插件',async()=>{
   applySnapshot(await request<ActivationSnapshot>(endpoint+'?action=activate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,enabled,token:activation.token})}));
   if(!pending.current)void refreshHealth();
   notifyPluginChange();setNotice((enabled?'已启用 ':'已停用 ')+id+(enabled&&id==='webdeck.bookmarks'?'；入口状态可在详情中查看。':enabled?'；有页面的应用可从侧栏进入。':''));
 });}
 async function openView(id:string){await run('加载静态预览',async()=>{
  const [preview]=await Promise.all([request<{id:string;html:string}>(endpoint+'?view='+encodeURIComponent(id)),refreshHealth()]);
  setView(preview);
 });}
 async function begin(id:string){if(!activation)return;await run('检查卸载影响',async()=>{const p=await request<UninstallPlan>(endpoint+'?plan='+encodeURIComponent(id));setData('keep');setConfirmation('');setStage(1);setPlan({...p,activationToken:activation.token});});}
 const stalePlan=!!plan&&!!activation&&plan.activationToken!==activation.token;
 async function uninstall(){if(statusError||!activation||!plan||stalePlan||plan.blockers.length||stage!==2||data==='purge'&&confirmation!==plan.id)return;
  await run('清理插件文件',async()=>{const result=await request<Removal>(endpoint+'?action=uninstall',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:plan.id,token:plan.token,data,...(data==='purge'?{confirmPurge:confirmation}:{})})});notifyPluginChange();setPlan(null);setNotice(removalNotice(result));await load();});
 }
 const statuses=new Map(activation?.statuses.map(s=>[s.manifest.id,s])??[]);
 const enabledCount=activation?.statuses.filter(s=>s.effective).length;
 const blockedCount=activation?.statuses.filter(s=>s.desiredEnabled&&!s.effective).length;
 const filtered=plugins.filter(m=>{const s=statuses.get(m.id);return (m.name+' '+m.id).toLowerCase().includes(query.trim().toLowerCase())&&(statusFilter==='all'||!activation||statusFilter==='enabled'&&s?.effective||statusFilter==='disabled'&&s&&!s.desiredEnabled||statusFilter==='blocked'&&s?.desiredEnabled&&!s.effective);});
 const locked=!!busy||loading||syncing;
 const stateLocked=locked||statusError||!activation;
 const installation=<> <section id="install-local-plugin" className="panel plugin-upload"><h2>安装本地插件</h2><p className="muted">选择本机生成或可信来源的安装包。安装后默认停用；启用即可打开业务页面。</p><div className="plugin-controls"><label className="plugin-file"><Upload size={18}/><span>选择 .lifeos-plugin 文件</span><input ref={input} type="file" accept=".lifeos-plugin" disabled={locked||!!plan} onChange={e=>{setFile(e.target.files?.[0]??null);setPreview(null);}}/></label><button className="btn" disabled={!file||locked||!!plan} onClick={inspect}>检查安装包</button></div>
 {preview&&<div className="plugin-preview"><strong>{preview.manifest.name} · {preview.manifest.version}</strong><p className="muted">{preview.manifest.id} · {kindLabel[preview.manifest.kind]} · {preview.files} 个文件 · {preview.bytes} 字节</p><p>父模块：{preview.manifest.parent??'无'}；依赖：{preview.manifest.dependencies.map(d=>d.id+'@'+d.version).join('、')||'无'}</p><p>请求能力：{preview.manifest.capabilities.join('、')||'无'}</p><p>业务资源：{preview.manifest.resources.filter(r=>r.retention==='business').map(r=>r.kind+':'+r.key).join('、')||'无'}</p>{existing&&<p role="status">列表中已有 {existing.id}（{existing.version}），请核对版本。为避免重复安装，已保留所选文件。</p>}
 <button className="btn primary" disabled={stateLocked||!!plan||!!existing} onClick={install}>确认安装文件</button> <button className="btn" disabled={locked} onClick={clearFile}>取消</button></div>}
 </section>
 <div id="install-guide"><AppInstallGuide snapshot={activation} builtins={builtins} mode="install" onManage={()=>{setQuery('');setStatusFilter('all');setActiveTab('manage');}} onInstallBuiltin={id=>void installBuiltin(id)} busy={stateLocked||!!plan}/></div></>;
 return <div className="shell"><ProductSidebar snapshot={activation} pending={loading} page="插件管理"/>
 <main className="main"><header className="topbar"><div><Link href="/" className="muted">工作台</Link><ChevronRight size={14}/><strong>插件管理</strong></div><span className="local-label">本地实例</span></header>
 <div className="content plugin-manager-compact">
 <div className="manager-heading"><div className="manager-summary" aria-label="插件状态概览"><span>已安装 <strong>{activation?plugins.length:'—'}</strong></span><span>已启用 <strong>{enabledCount??'—'}</strong></span><span>依赖暂停 <strong>{blockedCount??'—'}</strong></span><span>已停用 <strong>{activation?plugins.length-(enabledCount??0)-(blockedCount??0):'—'}</strong></span></div><details className="manager-help"><summary>高级管理</summary><div className="actions"><Link className="btn" href="/?page=settings&amp;section=services">服务管理</Link><Link className="btn" href="/?page=settings&amp;section=managed">动态工具</Link><Link className="btn" href="/?page=settings&amp;section=approvals">权限审批</Link><Link className="btn" href="/?page=settings&amp;section=delivery">交付协调</Link><Link className="btn" href="/?page=audit&amp;section=runs">运行记录</Link><Link className="btn" href="/?page=audit&amp;section=removal">卸载事务</Link><Link className="btn" href="/?page=audit&amp;section=tasks">业务任务</Link></div><p className="muted">仅可信本机使用。安装包完整性校验不代表发布者可信。</p></details></div>
 {statusError&&<div role="alert" className="alert error">插件状态暂不可用，应用入口已隐藏；请在服务恢复后点击刷新列表。{activeTab!=='manage'&&<button className="btn" disabled={locked} onClick={()=>run('刷新列表',load)}>刷新列表</button>}</div>}{busy&&<p role="status" className="plugin-working">{busy}…</p>}{error&&!plan&&<div role="alert" className="alert error">{error}</div>}{notice&&<div role="status" className="alert success">{notice}</div>}
 <ProductTabs items={managementTabs} value={activeTab} onChange={tab=>{if(tab!=='catalog')clearFile();setView(null);setActiveTab(tab);}} disabled={!!plan||locked} label="插件管理分类"/>
 {activeTab==='updates'?<AppInstallGuide snapshot={activation} builtins={builtins} mode="updates" onUpgradeBuiltin={p=>void upgradeBuiltin(p)} onRollbackBuiltin={p=>void upgradeBuiltin(p,true)} busy={stateLocked||!!plan}/>:activeTab==='catalog'?<><UnifiedCatalog builtin={builtins.catalog} refreshBuiltin={refreshCatalog} snapshot={activation} health={health} onManage={(id,source)=>{setQuery(source==='discovered'?'':id);setStatusFilter('all');if(source==='managed'){window.location.assign('/?page=settings&section=managed');}else if(source==='discovered'){document.getElementById('install-guide')?.scrollIntoView({block:'start'});}else setActiveTab('manage');}}/>{installation}</>:<>
 <section id="installed-plugins" className="panel table-panel"><div className="toolbar"><h2 className="table-title">已安装插件 ({activation?plugins.length:"—"})</h2><button className="btn" aria-label="刷新列表" disabled={locked} onClick={()=>run('刷新列表',load)}><RefreshCw size={15}/></button><label className="manager-filter"><span className="muted">状态</span><select aria-label="筛选插件状态" value={statusFilter} disabled={stateLocked} onChange={e=>setStatusFilter(e.target.value as typeof statusFilter)}><option value="all">全部</option><option value="enabled">已启用</option><option value="disabled">已停用</option><option value="blocked">依赖暂停</option></select></label><label className="search"><Search size={16}/><input aria-label="搜索插件" placeholder="搜索插件" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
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
 {plan&&<section className="panel plugin-preview removal-confirmation" aria-label="卸载确认"><h2>{stage===1?'卸载影响检查':'业务数据处理确认'}</h2><p>目标：<strong>{plan.id}</strong></p>{scope&&<>
  <p>{scope.program}</p>
  <p role="status"><strong>{scope.files}</strong></p>
  <p>{scope.outside}</p>
 </>}
 {stalePlan&&<div role="alert" className="alert error">插件状态已变化，请取消后重新检查卸载影响。</div>}
 {plan.blockers.length>0&&<div role="alert" className="alert error">以下依赖阻止卸载：{plan.blockers.join('、')}</div>}
 {stage===2&&<><label className="radio-row"><input type="radio" name="data" checked={data==='keep'} disabled={locked} onChange={()=>{setData('keep');setConfirmation('');}}/>保留业务数据（默认）</label><label className="radio-row"><input type="radio" name="data" checked={data==='purge'} disabled={locked} onChange={()=>setData('purge')}/>彻底删除受影响插件的专属业务文件</label>{data==='purge'&&<label className="plugin-confirm">输入插件 ID {plan.id} 以二次确认删除<input value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={locked}/></label>}</>}
 {error&&<div role="alert" className="alert error">{error}</div>}
 <div className="modal-actions"><button className="btn" disabled={locked} onClick={()=>{setPlan(null);setError('');}}>取消</button>{stage===1?<button className="btn danger" disabled={stateLocked||stalePlan||!!plan.blockers.length} onClick={()=>setStage(2)}>下一步</button>:<><button className="btn" disabled={locked} onClick={()=>setStage(1)}>返回</button><button className="btn danger" disabled={stateLocked||stalePlan||!!plan.blockers.length||(data==='purge'&&confirmation!==plan.id)} onClick={uninstall}>确认卸载{data==='purge'?(plan.businessData.length?'并删除数据':'（无专属文件）'):'并保留数据'}</button></>}</div></section>}
 </>}
 </div></main></div>;
}
