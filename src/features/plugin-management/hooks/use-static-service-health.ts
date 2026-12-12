'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {ServiceHealth} from '@/src/supervisor/service-health';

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
