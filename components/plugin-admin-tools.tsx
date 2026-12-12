'use client';
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
import type {ServiceHealth} from '@/src/supervisor/service-health';
import {ProductTabs} from './product-ui';
import {WebdeckServiceControls} from './webdeck-service-controls';
import RuntimeRuns from './runtime-runs';
import ManagedTools from './managed-tools';
import PluginDeliveryCenter from './plugin-delivery-center';
import RuntimeApprovals from './runtime-approvals';
import RemovalStatus from './removal-status';
import KernelTasks from './kernel-tasks';

export function useStaticServiceHealth(){
 const [health,setHealth]=useState<ServiceHealth|null>(null);
 const seq=useRef(0);
 const refreshHealth=useCallback(async()=>{
  const n=++seq.current;
  let value:ServiceHealth;
  try{const r=await fetch('/api/plugins?health=static',{cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('health');value=await r.json();}
  catch{value={state:'unavailable',checkedAt:new Date().toISOString()};}
  if(n===seq.current)setHealth(value);
 },[]);
 useEffect(()=>{void refreshHealth();const t=setInterval(()=>void refreshHealth(),15000);return()=>{seq.current++;clearInterval(t);};},[refreshHealth]);
 return {health,refreshHealth};
}
function ServiceSettings({snapshot}:{snapshot:ActivationSnapshot|null}){
 const {health,refreshHealth}=useStaticServiceHealth();
 return <>
 <section className="panel plugin-health" aria-label="独立页面服务"><div className="plugin-health-copy"><strong>独立页面服务</strong><p className="muted">127.0.0.1:3001 · {health?.checkedAt?new Date(health.checkedAt).toLocaleTimeString('zh-CN'):'检查中'}</p></div><span className={'status '+(health?.state==='ready'?'on':'')} role="status">{health?.state==='ready'?'页面服务就绪':health?.state==='mismatch'?'服务或存储不匹配':health?.state==='unavailable'?'页面服务不可用':'检查中'}</span><button className="btn" onClick={refreshHealth}>检测服务</button></section>
 <section className="panel"><h2>网页收藏运行环境</h2><WebdeckServiceControls enabled={!!snapshot?.statuses.some(s=>s.manifest.id==='webdeck.bookmarks'&&s.effective)} locked={!snapshot}/></section>
 </>;
}
const settingsTabs=[{id:'services',label:'服务管理'},{id:'managed',label:'动态工具'},{id:'approvals',label:'权限审批'},{id:'delivery',label:'交付协调'}] as const;
const auditTabs=[{id:'history',label:'操作历史'},{id:'runs',label:'运行记录'},{id:'removal',label:'卸载事务'},{id:'tasks',label:'业务任务'}] as const;
export function PluginSettingsTools({snapshot,section}:{snapshot:ActivationSnapshot|null;section?:string}){
 type Id=typeof settingsTabs[number]['id'];
 const [tab,setTab]=useState<Id>(settingsTabs.find(t=>t.id===section)?.id??'services');
 return <><ProductTabs items={settingsTabs} value={tab} onChange={setTab} label="系统管理分类"/>{tab==='delivery'?<PluginDeliveryCenter snapshot={snapshot}/>:tab==='managed'?<ManagedTools/>:tab==='approvals'?<RuntimeApprovals/>:<ServiceSettings snapshot={snapshot}/>}</>;
}
export function PluginAuditTools({section,history}:{section?:string;history:ReactNode}){
 type Id=typeof auditTabs[number]['id'];
 const [tab,setTab]=useState<Id>(auditTabs.find(t=>t.id===section)?.id??'history');
 return <><ProductTabs items={auditTabs} value={tab} onChange={setTab} label="操作日志分类"/>{tab==='runs'?<RuntimeRuns/>:tab==='removal'?<RemovalStatus/>:tab==='tasks'?<KernelTasks/>:history}</>;
}
