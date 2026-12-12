'use client';
import {useEffect,useRef,useState} from 'react';
import {emptyDashboard,readDashboard,type DashboardData} from '../model/dashboard';

const storageKey='lifeos.home.dashboard.v1';

export function useHomeDashboardStorage(){
 const [data,setData]=useState<DashboardData>(emptyDashboard),[ready,setReady]=useState(false),[error,setError]=useState('');
 const current=useRef(data);
 function readLocal(){
  try{
   const raw=localStorage.getItem(storageKey);
   const next=raw===null?emptyDashboard:readDashboard(JSON.parse(raw));
   current.current=next;setData(next);setError('');setReady(true);
  }catch{setError('本地仪表盘数据无法读取，已暂停写入，原始记录保留。');}
 }
 useEffect(readLocal,[]);
 function save(next:DashboardData){if(!ready)return false;try{localStorage.setItem(storageKey,JSON.stringify(next));current.current=next;setData(next);setError('');return true;}catch{setError('本地保存失败，原有记录保留。');return false;}}
 return {data,ready,error,setError,current,readLocal,save};
}
