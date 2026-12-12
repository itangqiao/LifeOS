'use client';
import {useEffect,useRef,useState} from 'react';
import {emptyDashboard,type DashboardData} from '../model/dashboard';
import {commitDashboard,dashboardStorageKey,readDashboardSnapshot,type DashboardUpdate} from '../model/dashboard-storage';

export function useHomeDashboardStorage(){
 const [data,setData]=useState<DashboardData>(emptyDashboard),[ready,setReady]=useState(false),[error,setError]=useState('');
 const raw=useRef<string|null>(null),generation=useRef(0);
 function readLocal(){
  generation.current++;
  try{
   const snapshot=readDashboardSnapshot(localStorage);
   raw.current=snapshot.raw;setData(snapshot.data);setError('');setReady(true);
  }catch{setReady(false);setError('本地仪表盘数据无法读取，已暂停写入，原始记录保留。');}
 }
 useEffect(readLocal,[]);
 async function save(update:DashboardUpdate):Promise<boolean>{
  if(!ready)return false;
  const expectedGeneration=generation.current;
  try{
   if(!navigator.locks){setError('当前浏览器无法安全协调多个标签页，已暂停写入，原始记录保留。');return false;}
   return await navigator.locks.request(dashboardStorageKey,{signal:AbortSignal.timeout(5000)},()=>{
    // A previous queued action detected a conflict: all actions from its old view must stop.
    if(expectedGeneration!==generation.current)return false;
    const outcome=commitDashboard(localStorage,raw.current,update);
    raw.current=outcome.raw;setData(outcome.data);
    if(outcome.kind==='conflict'){
     generation.current++;
     setError('本地记录已在其他标签页更改，已载入最新记录。本次修改未保存，请确认后重试。');
     return false;
    }
    if(outcome.kind==='rejected'){setError('记录已变化或达到上限，请检查后重试。');return false;}
    setError('');return true;
   });
  }catch{setError('本地保存失败，原有记录保留，请重试。');return false;}
 }
 return {data,ready,error,setError,readLocal,save};
}
