'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Copy,Package,Terminal} from 'lucide-react';
import {businessAppRecipes,businessAppState,pluginAppHref} from '@/src/modules/plugin-apps';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
const labels={unknown:'状态待确认',missing:'未安装',disabled:'已停用',blocked:'依赖暂停',ready:'已启用',unsupported:'无可用页面'};
export function AppInstallGuide({snapshot,manager=false}:{snapshot:ActivationSnapshot|null;manager?:boolean}){
 const [message,setMessage]=useState('');
 async function copy(text:string){try{await navigator.clipboard.writeText(text);setMessage('命令已复制，请在本机终端确认后运行。');}catch{setMessage('复制失败，请手动选择命令。');}}
 return <section className="panel app-install-guide" aria-label="业务插件安装引导"><div className="plugin-view-head"><h2>业务插件安装引导</h2><Package size={18}/></div><p className="muted">在仓库根目录生成安装包，再检查、安装并启用。命令由你在本机执行；网页不会自动联网、读取家谱或安装程序。</p>
 {manager&&<div className="recipe-command"><span>准备导出目录</span><code>mkdir -p -m 700 .lifeos/exports</code><button className="btn" onClick={()=>void copy('mkdir -p -m 700 .lifeos/exports')}><Copy size={14}/>复制</button></div>}
 <div className="recipe-grid">{businessAppRecipes.map(r=>{
  const state=businessAppState(snapshot,r.id);
  return <div className="recipe-card" key={r.id}><div className="recipe-title"><strong>{r.name}</strong><span className={'status '+(state==='ready'?'on':'')}>{labels[state]}</span></div><p className="muted">{r.description}</p>
  {manager?<details><summary><Terminal size={14}/>生成安装包</summary><p className="muted">{r.note}</p>{r.id==='family.graph'&&<p className="muted">先按模块 README 安装 Graphviz 与中文字体，并执行 <code>npm install --prefix plugins/family-graph --no-save --no-package-lock --ignore-scripts relationship.js@1.2.9</code>。真实资料请使用本机私有 JSON。</p>}<pre className="recipe-code">{r.command}</pre><button className="btn" onClick={()=>void copy(r.command)}><Copy size={14}/>复制生成命令</button></details>:null}
  {state==='ready'?<Link className="btn primary" href={pluginAppHref(r.id)}>打开应用</Link>:manager?<a className="btn" href={state==='missing'?'#install-local-plugin':'#installed-plugins'}>{state==='missing'?'导入安装包':'查看安装状态'}</a>:<Link className="btn" href={'/plugins#'+(state==='missing'?'install-guide':'installed-plugins')}>{state==='missing'?'安装引导':'管理应用'}</Link>}
  </div>;
 })}</div>{message&&<p role="status" className="muted">{message}</p>}</section>;
}
