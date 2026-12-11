'use client';
import {useEffect,useState} from 'react';
import {Inbox,RefreshCw,Search} from 'lucide-react';
import Link from 'next/link';
import type {IntelligenceInboxView} from '@/src/supervisor/intelligence-inbox-view';
const size=30;
export default function IntelligenceInbox(){
 const [data,setData]=useState<IntelligenceInboxView|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
 const [query,setQuery]=useState(''),[source,setSource]=useState(''),[day,setDay]=useState(''),[page,setPage]=useState(0);
 useEffect(()=>{
  let alive=true,busy=false;let controller:AbortController|undefined;
  async function load(){
   if(busy)return;busy=true;controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),5000);
   try{const res=await fetch('/api/intelligence-inbox',{cache:'no-store',signal:controller.signal});if(!res.ok)throw Error(res.status===403?'AI 情报插件未启用或访问受限':'收件箱暂不可读取');const view=await res.json() as IntelligenceInboxView;if(alive){setData(view);setError('');}}
   catch(e){if(alive){setData(null);setError(e instanceof Error?e.message:'读取失败');}}
   finally{clearTimeout(timeout);busy=false;if(alive)setLoading(false);}
  }
  void load();const timer=setInterval(()=>void load(),10000);
  return()=>{alive=false;clearInterval(timer);controller?.abort();};
 },[revision]);
 const rows=data?.rows??[],days=[...new Set(rows.map(r=>r.day))],filtered=rows.filter(r=>(!source||r.source===source)&&(!day||r.day===day)&&(!query.trim()||r.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())));
 const count=Math.max(1,Math.ceil(filtered.length/size)),current=Math.min(page,count-1),visible=filtered.slice(current*size,(current+1)*size);
 return <section className="panel" aria-label="本地情报收件箱" style={{minWidth:0,maxWidth:'100%',overflowWrap:'anywhere'}}><div className="plugin-view-head" style={{flexWrap:'wrap'}}><div style={{minWidth:0}}><h2><Inbox size={18}/> 本地情报收件箱</h2><p className="muted">按北京时间观测日期归档 · 来自现有日报持久收据</p></div><button className="btn" disabled={loading} onClick={()=>{setLoading(true);setData(null);setRevision(n=>n+1);}}><RefreshCw size={15}/>刷新收件箱</button></div>
 {loading&&!data?<div className="plugin-skeleton" aria-busy="true" aria-label="加载收件箱"><div/><div/><div/></div>:error?<p role="alert" className="alert error">{error}</p>:data?<><p className="muted">{data.initialized?'已入箱 '+rows.length+' 条':'尚未建立日报收件箱'} · 最近检查 {new Date(data.checkedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</p>
 <div className="toolbar plugin-controls" style={{minWidth:0,padding:'8px 0',justifyContent:'flex-start'}}><label className="search" style={{minWidth:0,maxWidth:'100%'}}><Search size={16}/><input style={{minWidth:0,maxWidth:'100%'}} aria-label="搜索情报标题" value={query} placeholder="搜索情报" onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label><label style={{minWidth:0,maxWidth:'100%'}}>来源 <select aria-label="情报来源" value={source} onChange={e=>{setSource(e.target.value);setPage(0);}}><option value="">全部来源</option>{['ChatGPT','Codex','OpenAI 模型','会员政策'].map(s=><option key={s}>{s}</option>)}</select></label><label style={{minWidth:0,maxWidth:'100%'}}>日期 <select aria-label="观测日期" value={day} onChange={e=>{setDay(e.target.value);setPage(0);}}><option value="">全部日期</option>{days.map(d=><option key={d}>{d}</option>)}</select></label></div>
 {visible.length?<div className="intelligence-timeline">{visible.map((r,i)=><div key={r.id}>{(i===0||visible[i-1].day!==r.day)&&<h3 style={{marginTop:16}}>{r.day}</h3>}<article className="panel" style={{marginBottom:8,minWidth:0,overflowWrap:'anywhere'}}><small className="muted">{r.source} · {r.kind==='new-index'?'新增索引':'索引变化'}</small><p><strong>{r.title}</strong></p><small className="muted">{r.precision==='observation'?'观测时间':'来源日期'}：{r.precision==='day'?r.date:new Date(r.date).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})} · 入箱（北京时间）：{new Date(r.publishedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</small></article></div>)}</div>:<p className="empty">{rows.length?'没有符合条件的情报':data.initialized?'暂无已入箱情报。':'首次实际日报入箱后显示记录。'}</p>}
 <div className="plugin-controls"><button className="btn" disabled={current===0} onClick={()=>setPage(current-1)}>上一页</button><span className="muted">{current+1} / {count} · {filtered.length} 条</span><button className="btn" disabled={current+1>=count} onClick={()=>setPage(current+1)}>下一页</button></div></>:null}
 <p className="muted">入箱表示本地收据已写入。人工确认、外部通知与完整官方正文需要独立证据。<Link href="/apps/ai.intelligence">返回 AI 情报</Link></p></section>;
}
