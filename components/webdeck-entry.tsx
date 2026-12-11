'use client';
import {useEffect,useState} from 'react';
import {ExternalLink,Bookmark} from 'lucide-react';
import {webdeckOrigin} from '@/src/modules/webdeck-entry';
export default function WebDeckEntry(){
 const [entry,setEntry]=useState<{origin:string|null;error:boolean}|null>(null);
 useEffect(()=>{const c=new AbortController();let active=true;fetch('/api/webdeck/entry',{cache:'no-store',signal:c.signal}).then(async r=>{if(!r.ok)throw Error('entry unavailable');const data=await r.json();if(active)setEntry({origin:webdeckOrigin(typeof data.origin==='string'?data.origin:undefined),error:false});}).catch(()=>{if(active)setEntry({origin:null,error:true});});return()=>{active=false;c.abort();};},[]);
 return <section className="panel" aria-label="网页收藏工作区"><div className="plugin-view-head"><div><h1>网页收藏</h1><p className="muted">WebDeck · 独立收藏桌面与跨设备数据共享</p></div><Bookmark size={24}/></div>
 {!entry?<p role="status">正在读取入口配置…</p>:entry.error?<p role="alert">入口不可用，请检查插件启用状态后刷新。</p>:entry.origin?<><p>使用独立 HTTPS 登录和同一份 PostgreSQL 收藏数据。</p><a className="btn primary" href={entry.origin+'/'} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/>打开收藏桌面</a><p className="muted">当前本机 HTTP 工作台使用独立页面打开方式；停用此插件只移除工作台入口，独立服务及数据库继续保留。</p></>:<><p role="status">尚未配置 WebDeck HTTPS 服务地址。</p><p>在本机服务环境中设置 LIFEOS_WEBDECK_ORIGIN 为已部署的 WebDeck HTTPS origin，再重启 LifeOS。</p><p className="muted">收藏数据保留于独立数据库，安装或卸载此入口不会删除业务数据。</p></>}
 </section>;
}
