'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Bookmark} from 'lucide-react';
import dynamic from 'next/dynamic';
const NativeWorkspace=dynamic(()=>import('@/plugins/webdeck/ui/NativeWorkspace'),{ssr:false,loading:()=> <p role="status">正在加载网页收藏…</p>});
import {webdeckOrigin,webdeckEmbedParent} from '@/src/modules/webdeck-entry';
export default function WebDeckEntry(){
 const [entry,setEntry]=useState<{origin:string|null;parent:string|null;error:boolean;native:boolean}|null>(null);
 useEffect(()=>{const c=new AbortController();let active=true;fetch('/api/webdeck/entry',{cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)throw Error('entry unavailable');const data=await r.json();const origin=webdeckOrigin(typeof data.origin==='string'?data.origin:undefined);const configuredNative=data.mode==='native-host';const parent=configuredNative?webdeckOrigin(data.parent):webdeckEmbedParent(origin,typeof data.parent==='string'?data.parent:undefined);let native=false;if(parent&&window.location.origin===parent){const probe=await fetch('/api/webdeck/native-status',{cache:'no-store',signal:c.signal,redirect:'error'});if(probe.ok){const status=await probe.json();if(status.mode!=='native-host')throw Error('invalid native host status');native=true;}else if(configuredNative||probe.status!==404)throw Error('native host unavailable');}if(active)setEntry({origin:parent?origin:null,parent,error:false,native});}).catch(()=>{if(active)setEntry({origin:null,parent:null,error:true,native:false});});return()=>{active=false;c.abort();};},[]);
 if(entry?.native&&entry.parent&&typeof window!=='undefined'&&window.location.origin===entry.parent)return <section className="webdeck-native" aria-label="网页收藏工作区"><NativeWorkspace/></section>;
 if(entry?.origin&&entry.parent&&typeof window!=='undefined'&&window.location.origin===entry.parent)return <section className="webdeck-embedded" aria-label="网页收藏工作区"><iframe className="webdeck-embedded-frame" title="WebDeck 收藏桌面" src={entry.origin+'/embed'} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads" referrerPolicy="no-referrer"/></section>;
 return <section className="panel" aria-label="网页收藏工作区"><div className="plugin-view-head"><div><h1>网页收藏</h1><p className="muted">WebDeck · LifeOS 标准应用</p></div><Bookmark size={24}/></div>
 {!entry?<p role="status">正在读取插件运行配置…</p>:entry.error?<p role="alert">插件入口不可用，请检查启用状态后刷新。</p>:<><p role="status">网页收藏需要已配置的 LifeOS HTTPS 工作台。</p><p className="muted">请在插件管理中检查运行环境，并通过配置的 LifeOS 工作台地址访问。</p><Link className="btn" href="/plugins">插件管理</Link></>}
 </section>;
}
