'use client';
import {useEffect,useState} from 'react';
import {ExternalLink,Bookmark} from 'lucide-react';
import {webdeckOrigin,webdeckEmbedParent} from '@/src/modules/webdeck-entry';
export default function WebDeckEntry(){
 const [entry,setEntry]=useState<{origin:string|null;parent:string|null;error:boolean}|null>(null);
 useEffect(()=>{const c=new AbortController();let active=true;fetch('/api/webdeck/entry',{cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)throw Error('entry unavailable');const data=await r.json();const origin=webdeckOrigin(typeof data.origin==='string'?data.origin:undefined);const parent=webdeckEmbedParent(origin,typeof data.parent==='string'?data.parent:undefined);if(active)setEntry({origin,parent,error:false});}).catch(()=>{if(active)setEntry({origin:null,parent:null,error:true});});return()=>{active=false;c.abort();};},[]);
 if(entry?.origin&&entry.parent&&typeof window!=='undefined'&&window.location.origin===entry.parent)return <section className="webdeck-embedded" aria-label="网页收藏工作区"><div className="webdeck-embedded-toolbar"><a className="btn" href={entry.origin+'/'} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>独立打开</a></div><iframe className="webdeck-embedded-frame" title="WebDeck 收藏桌面" src={entry.origin+'/embed'} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads" referrerPolicy="no-referrer"/></section>;
 return <section className="panel" aria-label="网页收藏工作区"><div className="plugin-view-head"><div><h1>网页收藏</h1><p className="muted">WebDeck · 独立收藏桌面与跨设备数据共享</p></div><Bookmark size={24}/></div>
 {!entry?<p role="status">正在读取入口配置…</p>:entry.error?<p role="alert">入口不可用，请检查插件启用状态后刷新。</p>:entry.origin?<><p>使用独立 HTTPS 登录和同一份 PostgreSQL 收藏数据。</p><a className="btn primary" href={entry.origin+'/'} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>打开收藏桌面</a><p className="muted">当前访问地址使用独立页面打开方式。配置同站 HTTPS 工作台后可在右侧内嵌；停用此插件只移除工作台入口，独立服务及数据库继续保留。</p></>:<><p role="status">尚未配置 WebDeck HTTPS 服务地址。</p><p>在本机服务环境中设置 LIFEOS_WEBDECK_ORIGIN 为已部署的 WebDeck HTTPS origin，再重启 LifeOS。</p><p className="muted">收藏数据保留于独立数据库，安装或卸载此入口不会删除业务数据。</p></>}
 </section>;
}
