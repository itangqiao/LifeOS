'use client';
import {WebdeckLaunch, WebdeckServiceControls} from '@/plugins/webdeck/ui';
import {probeWebdeck} from '@/src/modules/webdeck-readiness';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Copy,Package,Terminal} from 'lucide-react';
import {businessAppRecipes,businessAppState,pluginAppHref} from '@/src/modules/plugin-apps';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
const trustedIds=['webdeck.bookmarks','knowledge.reading'] as const;
type Builtin={id:string;mode:string;availableVersion:string;installedVersion:string|null;canUpgrade:boolean;canRollback:boolean;rollbackSha256:string|null;token:string;sha256:string};
const labels={unknown:'状态待确认',missing:'未安装',disabled:'已停用',blocked:'依赖暂停',ready:'已启用',unsupported:'无可用页面'};
export function AppInstallGuide({snapshot,manager=false,onInstallBuiltin,onUpgradeBuiltin,onRollbackBuiltin,busy=false,mode='all',onManage}:{snapshot:ActivationSnapshot|null;manager?:boolean;onInstallBuiltin?:(p:{id:string;token:string;sha256:string})=>void;onUpgradeBuiltin?:(p:{id:string;token:string;sha256:string})=>void;onRollbackBuiltin?:(p:{id:string;token:string;sha256:string})=>void;busy?:boolean;mode?:'all'|'install'|'updates';onManage?:()=>void}){
 const [message,setMessage]=useState('');
 const [catalog,setCatalog]=useState<Builtin[]|string|null>(null);
 const [attempt,setAttempt]=useState(0);
 const token=snapshot?.token;
 const current=Array.isArray(catalog)&&catalog.every(entry=>entry.token===token)?catalog:null;
 const builtin=current?.find(entry=>entry.id==='webdeck.bookmarks');
 useEffect(()=>{
  setCatalog(null);
  if(!manager||!token)return;
  let alive=true;
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),5000);
  async function readCatalog(){
   try{
    const response=await fetch('/api/plugins?builtin=catalog',{cache:'no-store',signal:controller.signal});
    if(!alive)return;
    if(response.status===401||response.status===403){
     setCatalog('无权读取内置目录，请确认访问权限后重试。');
     return;
    }
    if(!response.ok)throw Error('catalog');
    const {entries}=await response.json() as {entries:Builtin[]};
    const trusted=entries.filter(item=>trustedIds.some(id=>id===item.id));
    const valid=trustedIds.every(id=>trusted.filter(item=>item.id===id).length===1)&&
      trusted.every(item=>item.mode==='trusted-local-package'&&item.token===token&&/^[a-f0-9]{64}$/.test(item.sha256));
    if(alive)setCatalog(valid?trusted:'内置目录与当前插件状态不一致，请重新读取。');
   }catch{
    if(alive)setCatalog('内置目录读取失败，请重试。');
   }finally{clearTimeout(timeout);}
  }
  void readCatalog();
  return()=>{alive=false;clearTimeout(timeout);controller.abort();};
 },[manager,token,attempt]);
 async function copy(text:string){try{await navigator.clipboard.writeText(text);setMessage('命令已复制，请在本机终端确认后运行。');}catch{setMessage('复制失败，请手动选择命令。');}}
 if(mode==='updates')return <section className="panel app-install-guide" aria-label="可用更新"><div className="plugin-view-head"><h2>可用更新</h2></div>{!token?<p role="status">等待插件状态确认</p>:typeof catalog==='string'?<><p role="alert" className="alert error">{catalog}</p><button className="btn" disabled={busy} onClick={()=>{setCatalog(null);setAttempt(n=>n+1);}}>重新读取目录</button></>:!builtin?<p role="status">正在检查可用更新…</p>:<>{builtin.canUpgrade?<div className="recipe-card"><strong>网页收藏</strong><p>{builtin.installedVersion} → {builtin.availableVersion}</p><button className="btn primary" disabled={busy||!onUpgradeBuiltin} onClick={()=>onUpgradeBuiltin?.({id:builtin.id,token:builtin.token,sha256:builtin.sha256})}>更新网页收藏</button></div>:<p className="empty">当前可信内置注册包暂无可执行更新。</p>}{builtin.canRollback&&<div className="recipe-card"><strong>版本回滚</strong><p className="muted">仅回滚注册包；业务数据与数据库保持不变。</p><button className="btn" disabled={busy||!onRollbackBuiltin||!builtin.rollbackSha256} onClick={()=>{if(builtin.rollbackSha256)onRollbackBuiltin?.({id:builtin.id,token:builtin.token,sha256:builtin.rollbackSha256});}}>回滚网页收藏注册包至 0.1.0</button></div>}<p className="muted">其他插件尚未提供可执行的版本更新；未检查的版本不会标记为最新。</p></>}</section>;
 return <section className="panel app-install-guide" aria-label="业务插件安装引导"><div className="plugin-view-head"><h2>业务插件安装引导</h2><Package size={18}/></div><p className="muted">网页收藏和知识精读可直接安装可信内置包。其他业务包按下方指引生成；联网、私人资料和服务配置仍需明确授权。</p>
 {manager&&<details><summary>手动生成安装包准备</summary><div className="recipe-command"><span>准备导出目录</span><code>mkdir -p -m 700 .lifeos/exports</code><button className="btn" onClick={()=>void copy('mkdir -p -m 700 .lifeos/exports')}><Copy size={14}/>复制</button></div></details>}
 <div className="recipe-grid">{businessAppRecipes.map(r=>{
  const state=businessAppState(snapshot,r.id);
  const trusted=trustedIds.some(id=>id===r.id);
  const entry=current?.find(item=>item.id===r.id);
  return <div className="recipe-card" key={r.id}><div className="recipe-title"><strong>{r.name}</strong><span className={'status '+(state==='ready'?'on':'')}>{labels[state]}</span></div><p className="muted">{r.description}</p>
  {manager&&!trusted?<details><summary><Terminal size={14}/>生成安装包</summary><p className="muted">{r.note}</p>{r.id==='family.graph'&&<p className="muted">先按模块 README 安装 Graphviz 与中文字体，并执行 <code>npm install --prefix plugins/family-graph --no-save --no-package-lock --ignore-scripts relationship.js@1.2.9</code>。真实资料请使用本机私有 JSON。</p>}<pre className="recipe-code">{r.command}</pre><button className="btn" onClick={()=>void copy(r.command)}><Copy size={14}/>复制生成命令</button></details>:null}
  {manager&&trusted&&(token&&typeof catalog==='string'?<>
   <p role="alert" className="alert error">{catalog}</p>
   <button type="button" className="btn" disabled={busy} onClick={()=>{setCatalog(null);setAttempt(n=>n+1);}}>重新读取目录</button>
  </>:<p className="muted" role="status">{entry?'内置版本 '+entry.availableVersion+' · '+(entry.installedVersion?'已安装 '+entry.installedVersion:'未安装'):token?'正在读取内置目录…':'等待插件状态确认'}</p>)}
  {manager&&mode==='all'&&r.id==='webdeck.bookmarks'&&builtin?.canUpgrade&&onUpgradeBuiltin&&<button className="btn primary" disabled={busy||builtin.token!==token} onClick={()=>onUpgradeBuiltin({id:builtin.id,token:builtin.token,sha256:builtin.sha256})}>更新网页收藏</button>}
  {manager&&mode==='all'&&r.id==='webdeck.bookmarks'&&builtin?.canRollback&&onRollbackBuiltin&&<button className="btn" disabled={busy||builtin.token!==token||!builtin.rollbackSha256} onClick={()=>{if(builtin.rollbackSha256)onRollbackBuiltin({id:builtin.id,token:builtin.token,sha256:builtin.rollbackSha256});}}>回滚网页收藏注册包至 0.1.0</button>}
  {manager&&state==='missing'&&trusted&&onInstallBuiltin?<button className="btn primary" disabled={busy||!entry||entry.token!==token} onClick={()=>{if(entry)onInstallBuiltin({id:entry.id,token:entry.token,sha256:entry.sha256});}}>一键安装{r.name}</button>:state==='ready'?(r.id==='webdeck.bookmarks'?<WebdeckLaunch key={token} probe={probeWebdeck} href={pluginAppHref(r.id)}/>:<Link className="btn primary" href={pluginAppHref(r.id)}>打开应用</Link>):manager&&state!=='missing'&&onManage?<button className="btn" onClick={onManage}>查看安装状态</button>:manager?<a className="btn" href={state==='missing'?'#install-local-plugin':'#installed-plugins'}>{state==='missing'?'导入安装包':'查看安装状态'}</a>:<Link className="btn" href={'/plugins#'+(state==='missing'?'install-guide':'installed-plugins')}>{state==='missing'?'安装引导':'管理应用'}</Link>}
  {manager&&mode==='all'&&r.id==='webdeck.bookmarks'&&<WebdeckServiceControls enabled={state==='ready'} locked={busy}/>}
  </div>;
 })}</div>{message&&<p role="status" className="muted">{message}</p>}</section>;
}
