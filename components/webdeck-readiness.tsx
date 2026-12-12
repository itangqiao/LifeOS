'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {probeWebdeck,statusCopy,type Readiness} from '@/src/modules/webdeck-readiness';
import {WEBDECK_ID} from '@/src/modules/webdeck-entry';
import {pluginAppHref} from '@/src/modules/plugin-apps';

export function useWebdeckReadiness(){
 const [state,setState]=useState<Readiness>('checking');
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(5000)]);
  void probeWebdeck(window.location.origin,signal).then(next=>{
   if(!controller.signal.aborted)setState(next);
  });
  return ()=>controller.abort();
 },[revision]);
 return {state,retry(){setState('checking');setRevision(n=>n+1);}};
}

export function WebdeckLaunch(){
 const {state,retry}=useWebdeckReadiness();
 return state==='ready'
  ? <Link className="btn primary" href={pluginAppHref(WEBDECK_ID)}>打开应用</Link>
  : <span><small role="status">{statusCopy[state]}</small>
    {state!=='checking'&&<button type="button" className="btn" onClick={retry}>重新检查入口</button>}</span>;
}
