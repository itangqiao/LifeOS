'use client';
import {WebdeckLaunch} from './webdeck-readiness';
import {useEffect,useState} from 'react';
import {WebdeckServiceControls} from './webdeck-service-controls';
import Link from 'next/link';
import {Copy,Package,Terminal} from 'lucide-react';
import {businessAppRecipes,businessAppState,pluginAppHref} from '@/src/modules/plugin-apps';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
type Builtin={id:string;availableVersion:string;installedVersion:string|null;canUpgrade:boolean;canRollback:boolean;rollbackSha256:string|null;token:string;sha256:string};
const labels={unknown:'状态待确认',missing:'未安装',disabled:'已停用',blocked:'依赖暂停',ready:'已启用',unsupported:'无可用页面'};
export function AppInstallGuide({snapshot,manager=false,onInstallBuiltin,onUpgradeBuiltin,onRollbackBuiltin,busy=false}:{snapshot:ActivationSnapshot|null;manager?:boolean;onInstallBuiltin?:(p:{id:string;token:string;sha256:string})=>void;onUpgradeBuiltin?:(p:{id:string;token:string;sha256:string})=>void;onRollbackBuiltin?:(p:{id:string;token:string;sha256:string})=>void;busy?:boolean}){
 const [message,setMessage]=useState('');
 const [builtin,setBuiltin]=useState<Builtin|null>(null);
 const token=snapshot?.token;
 useEffect(()=>{if(!manager||!token)return;let alive=true;setBuiltin(null);
  fetch('/api/plugins?builtin=catalog',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error('catalog');const c=await r.json() as {entries:Builtin[]};return c.entries.find(e=>e.id==='webdeck.bookmarks');}).then(p=>{if(alive&&p?.token===token)setBuiltin(p);}).catch(()=>{if(alive)setBuiltin(null);});
  return()=>{alive=false;};
 },[manager,token]);
 async function copy(text:string){try{await navigator.clipboard.writeText(text);setMessage('命令已复制，请在本机终端确认后运行。');}catch{setMessage('复制失败，请手动选择命令。');}}
 return <section className="panel app-install-guide" aria-label="业务插件安装引导"><div className="plugin-view-head"><h2>业务插件安装引导</h2><Package size={18}/></div><p className="muted">网页收藏可直接安装仓库内置入口。其他业务包按下方指引生成；联网、私人资料和服务配置仍需明确授权。</p>
 {manager&&<div className="recipe-command"><span>准备导出目录</span><code>mkdir -p -m 700 .lifeos/exports</code><button className="btn" onClick={()=>void copy('mkdir -p -m 700 .lifeos/exports')}><Copy size={14}/>复制</button></div>}
 <div className="recipe-grid">{businessAppRecipes.map(r=>{
  const state=businessAppState(snapshot,r.id);
  return <div className="recipe-card" key={r.id}><div className="recipe-title"><strong>{r.name}</strong><span className={'status '+(state==='ready'?'on':'')}>{labels[state]}</span></div><p className="muted">{r.description}</p>
  {manager&&r.id!=='webdeck.bookmarks'?<details><summary><Terminal size={14}/>生成安装包</summary><p className="muted">{r.note}</p>{r.id==='family.graph'&&<p className="muted">先按模块 README 安装 Graphviz 与中文字体，并执行 <code>npm install --prefix plugins/family-graph --no-save --no-package-lock --ignore-scripts relationship.js@1.2.9</code>。真实资料请使用本机私有 JSON。</p>}<pre className="recipe-code">{r.command}</pre><button className="btn" onClick={()=>void copy(r.command)}><Copy size={14}/>复制生成命令</button></details>:null}
  {manager&&r.id==='webdeck.bookmarks'&&<p className="muted">{builtin?'内置版本 '+builtin.availableVersion+' · '+(builtin.installedVersion?'已安装 '+builtin.installedVersion:'未安装'):'内置版本检查中或不可用'}</p>}
  {manager&&r.id==='webdeck.bookmarks'&&builtin?.canUpgrade&&onUpgradeBuiltin&&<button className="btn primary" disabled={busy||builtin.token!==token} onClick={()=>onUpgradeBuiltin({id:builtin.id,token:builtin.token,sha256:builtin.sha256})}>更新网页收藏</button>}
  {manager&&r.id==='webdeck.bookmarks'&&builtin?.canRollback&&onRollbackBuiltin&&<button className="btn" disabled={busy||builtin.token!==token||!builtin.rollbackSha256} onClick={()=>{if(builtin.rollbackSha256)onRollbackBuiltin({id:builtin.id,token:builtin.token,sha256:builtin.rollbackSha256});}}>回滚网页收藏注册包至 0.1.0</button>}
  {manager&&state==='missing'&&r.id==='webdeck.bookmarks'&&onInstallBuiltin?<button className="btn primary" disabled={busy||!builtin||builtin.token!==token} onClick={()=>{if(builtin)onInstallBuiltin({id:builtin.id,token:builtin.token,sha256:builtin.sha256});}}>一键安装网页收藏</button>:state==='ready'?(r.id==='webdeck.bookmarks'?<WebdeckLaunch key={token}/>:<Link className="btn primary" href={pluginAppHref(r.id)}>打开应用</Link>):manager?<a className="btn" href={state==='missing'?'#install-local-plugin':'#installed-plugins'}>{state==='missing'?'导入安装包':'查看安装状态'}</a>:<Link className="btn" href={'/plugins#'+(state==='missing'?'install-guide':'installed-plugins')}>{state==='missing'?'安装引导':'管理应用'}</Link>}
  {manager&&r.id==='webdeck.bookmarks'&&<WebdeckServiceControls enabled={state==='ready'} locked={busy}/>}
  </div>;
 })}</div>{message&&<p role="status" className="muted">{message}</p>}</section>;
}
