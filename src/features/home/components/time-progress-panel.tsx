'use client';

import {useEffect,useState} from 'react';
import {ChartNoAxesCombined} from 'lucide-react';
import {timeProgress} from '../model/dashboard';

export default function TimeProgressPanel(){
 const [now,setNow]=useState<Date|null>(null);
 useEffect(()=>{
  const tick=()=>setNow(new Date());
  tick();const timer=setInterval(tick,1000);
  return()=>clearInterval(timer);
 },[]);
 return <section className="life-dashboard" aria-label="生活仪表盘">
  <section className="panel life-widget" aria-label="时间进度" style={{maxWidth:'42rem'}}>
   <h2><ChartNoAxesCombined size={19}/>时间进度</h2>
   {now?<div className="life-progress">{timeProgress(now).map(({label,percent})=><div key={label}>
    <div><span>{label}</span><strong>{percent.toFixed(1)}%</strong></div>
    <progress max={100} value={percent} aria-label={label}/>
   </div>)}</div>:<p role="status" className="muted">正在读取本地时间…</p>}
  </section>
 </section>;
}
