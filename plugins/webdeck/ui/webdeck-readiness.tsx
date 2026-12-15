'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {statusCopy,type Readiness,type WebdeckProbe} from '../core/service-contract';

export function useWebdeckReadiness(probe:WebdeckProbe){
 const [state,setState]=useState<Readiness>('checking');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(5000)]);
  void probe(window.location.origin,signal).then(next=>{
   if(!controller.signal.aborted)setState(next);
  });
  return ()=>controller.abort();
 },[probe,revision]);
 return {state,retry(){setState('checking');setRevision(n=>n+1);}};
}

const compactCopy:Record<Readiness,string>={checking:'检查入口…',denied:'入口未授权',missing:'需配置 HTTPS',mismatch:'地址不匹配',unavailable:'入口状态未知',offline:'服务未响应',ready:'入口就绪'};
export function WebdeckLaunch({probe,href,compact=false}:{probe:WebdeckProbe;href:string;compact?:boolean}){
 const {state,retry}=useWebdeckReadiness(probe);
 return state==='ready'
  ? <Link className="btn primary" href={href}>打开应用</Link>
  : <span><small role="status" title={statusCopy[state]}>{compact?compactCopy[state]:statusCopy[state]}</small>
    {state!=='checking'&&<button type="button" className="btn" onClick={retry}>重新检查入口</button>}</span>;
}
