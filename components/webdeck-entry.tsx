'use client';
import {useWebdeckReadiness} from './webdeck-readiness';
import Link from 'next/link';
import {Bookmark} from 'lucide-react';
import dynamic from 'next/dynamic';
const NativeWorkspace=dynamic(()=>import('@/plugins/webdeck/ui/NativeWorkspace'),{ssr:false,loading:()=> <p role="status">正在加载网页收藏…</p>});
import {statusCopy} from '@/src/modules/webdeck-readiness';
export default function WebDeckEntry(){
 const {state,retry}=useWebdeckReadiness();
 if(state==='ready')return <section className="webdeck-native" aria-label="网页收藏工作区"><NativeWorkspace/></section>;
 return <section className="panel" aria-label="网页收藏工作区">
  <div className="plugin-view-head"><h1>网页收藏</h1><Bookmark size={24}/></div>
  {state==='mismatch'&&<p>网页收藏需要已配置的 LifeOS HTTPS 工作台。</p>}
  <p role="status">{statusCopy[state]}</p>
  {state!=='checking'&&<div className="actions">
   <button type="button" className="btn primary" onClick={retry}>重新检查入口</button>
   <Link className="btn" href="/plugins">插件管理</Link>
  </div>}
 </section>;
}
