'use client';
import {useEffect,useRef,useState} from 'react';
import type {WebdeckServiceStatus,WebdeckServiceState} from '@/src/supervisor/webdeck-control';
const labels:Record<WebdeckServiceState,string>={unmanaged:'插件运行环境待启用','configuration-required':'运行环境待配置',stopped:'服务已停止',starting:'服务启动中',running:'服务运行中',degraded:'服务健康异常',stopping:'服务停止中',failed:'服务启动或运行失败',unavailable:'服务状态不可用'};
export function WebdeckServiceControls({enabled,locked}:{enabled:boolean;locked:boolean}){
 const [status,setStatus]=useState<WebdeckServiceStatus|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const revision=useRef(0),operating=useRef(false);
 useEffect(()=>{let alive=true;const refresh=async()=>{if(operating.current)return;const v=revision.current;try{const r=await fetch('/api/plugins?health=webdeck',{cache:'no-store',signal:AbortSignal.timeout(4000)});if(!r.ok)throw Error();const s=await r.json() as WebdeckServiceStatus;if(alive&&v===revision.current)setStatus(s);}catch{if(alive&&v===revision.current)setStatus(null);}};void refresh();const timer=setInterval(()=>void refresh(),2000);return()=>{alive=false;clearInterval(timer);};},[]);
 async function act(action:'start'|'stop'){
  if(operating.current)return;operating.current=true;revision.current++;setBusy(true);setError('');
  try{const r=await fetch('/api/plugins?action=webdeck-'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:'webdeck.bookmarks'})});const s=await r.json();if(!r.ok)throw Error(s.error??'服务操作失败');setStatus(s);}catch(e){setError(e instanceof Error?e.message:'服务操作失败');}finally{operating.current=false;setBusy(false);}
 }
 return <section aria-label="网页收藏服务"><p role="status" className="muted">{status?labels[status.state]:'服务状态检查中或不可用'}</p>
 {status?.missing.length? <details><summary>查看缺少的运行配置</summary><p>{status.missing.join('、')}</p></details>:null}
 {status?.state==='unmanaged'&&<details><summary>服务托管配置</summary><p>在本机启动 LifeOS 前配置 LIFEOS_WEBDECK_NATIVE=1、LIFEOS_HTTPS_ORIGIN、LIFEOS_HTTPS_KEY、LIFEOS_HTTPS_CERT 和专用数据库运行角色；迁移兼容配置仍可使用。通过 LifeOS 统一启动并管理网页收藏服务。</p></details>}
 <div className="actions"><button className="btn" disabled={locked||busy||!enabled||!status||!['stopped','failed'].includes(status.state)} onClick={()=>void act('start')}>启动网页收藏服务</button><button className="btn" disabled={locked||busy||!status||!['running','degraded','starting'].includes(status.state)} onClick={()=>void act('stop')}>停止网页收藏服务</button></div>{error&&<p role="alert">{error}</p>}</section>;
}
