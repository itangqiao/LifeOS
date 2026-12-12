'use client';
import {useEffect,useState} from 'react';
import type {IntelligenceProductResponse} from '@/plugins/ai-intelligence/src/product-workspace';
const topics=['ChatGPT','会员政策','Codex','OpenAI 模型'] as const;
const sourceStates={first:'首次有效观测',changed:'索引变化',unchanged:'未发现索引变化',unavailable:'采集失败','not-collected':'未采集'};
const precision={day:'公告日期',timestamp:'发布时间',observation:'观测时间'};
const dateTime=(s:string)=>new Date(s).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
function emptyMessage(data:IntelligenceProductResponse,filtered:boolean,changes:boolean){
 const {productAttempts,membershipAttempts,sources}=data.digest;
 if(!productAttempts&&!membershipAttempts)return '当日暂无采集记录。请选择已有观测日。';
 if(filtered)return '没有符合条件的情报。';
 const attempted=sources.filter(s=>s.state!=='not-collected');
 const failures=attempted.filter(s=>s.state==='unavailable').length;
 if(failures)return failures===attempted.length
  ? '最近一次采集的来源均失败，无法确认是否有更新。'
  : '部分来源采集失败，当前没有可显示的情报。请查看当日各来源状态。';
 if(!changes)return '当日暂无可显示的采集证据。';
 if(attempted.length&&attempted.every(s=>s.state==='unchanged')&&!data.digest.truncated)
  return '已采集的来源未发现索引变化。';
 return '当日暂无变化候选。';
}
export default function IntelligenceProduct({endpoint='/api/intelligence-history',revision=0}:{endpoint?:'/api/intelligence-history';revision?:number}){
 const [data,setData]=useState<IntelligenceProductResponse|null>(null),[day,setDay]=useState(''),[topic,setTopic]=useState(''),[query,setQuery]=useState(''),[mode,setMode]=useState<'changes'|'facts'>('changes'),[selected,setSelected]=useState(''),[page,setPage]=useState(0),[refresh,setRefresh]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 useEffect(()=>{
  const controller=new AbortController();let alive=true;setBusy(true);setData(null);setError('');
  const timer=setTimeout(()=>controller.abort(),15000);
  void (async()=>{try{
   const res=await fetch(endpoint+(day?'?day='+encodeURIComponent(day):''),{cache:'no-store',signal:controller.signal});
   if(!res.ok){if(alive)setError(res.status===403?'AI 情报插件未启用或访问受限':'日报档案暂不可读取');return;}
   const view=await res.json() as IntelligenceProductResponse;
   if(alive){setData(view);setSelected('');setPage(0);}
  }catch{if(alive)setError(controller.signal.aborted?'读取日报档案超时，请重试。':'日报档案暂不可读取');}finally{clearTimeout(timer);if(alive)setBusy(false);}})();
  return()=>{alive=false;clearTimeout(timer);controller.abort();};
 },[day,revision,refresh,endpoint]);
 const items=(mode==='changes'?(data?.digest.candidates??[]).map(c=>({id:c.id,source:c.event.source,title:c.event.title,date:c.event.date,precision:c.event.precision,observedAt:c.observedAt,detail:c.event.kind==='new-index'?'新增索引':'索引内容变化',links:c.links,state:data?.reviews[c.id]})):(data?.facts??[]).map(f=>({...f,state:undefined}))).filter(r=>(!topic||r.source===topic)&&(!query.trim()||(r.title+' '+(r.detail??'')).toLowerCase().includes(query.trim().toLowerCase())));
 const count=Math.max(1,Math.ceil(items.length/25)),current=Math.min(page,count-1),visible=items.slice(current*25,(current+1)*25),detail=visible.find(x=>x.id===selected)??visible[0];
 const reset=()=>{setPage(0);setSelected('');};
 return <section className="panel" aria-label="原生 AI 情报工作区" style={{minWidth:0}}>
  <div className="plugin-view-head"><div><h2>AI 情报时间线</h2><p className="muted">本地日报档案 · 北京时间观测日</p></div><button className="btn" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>重新读取档案</button></div>
  {busy?<div className="plugin-skeleton" aria-busy="true" aria-label="加载情报档案"><div/><div/><div/></div>:error?<p role="alert" className="alert error">{error}</p>:data?<><div className="toolbar plugin-controls" style={{flexWrap:'wrap'}}>
  <label>观测日期 <select aria-label="日报观测日期" value={data.day} onChange={e=>{setDay(e.target.value);reset();}}>{[...new Set([data.today,data.day,...data.days.map(d=>d.day)])].sort().reverse().map(d=><option key={d} value={d}>{d}{d===data.today?'（今天）':''}</option>)}</select></label>
  <label>主题 <select aria-label="日报主题" value={topic} onChange={e=>{setTopic(e.target.value);reset();}}><option value="">全部</option>{topics.map(t=><option key={t}>{t}</option>)}</select></label>
  <label>搜索 <input aria-label="搜索日报情报" value={query} onChange={e=>{setQuery(e.target.value);reset();}} placeholder="标题或证据"/></label></div>
  <p className="muted">产品采集 {data.digest.productAttempts} 次 · 会员采集 {data.digest.membershipAttempts} 次 · 候选 {data.digest.candidates.length} 条</p>
  {data.digest.truncated||data.factTruncated||data.ambiguousMembership?<p role="status" className="muted">部分证据存在截断或同一时间的会员观测歧义，显示范围有限。</p>:null}
  <div className="tabs"><button type="button" aria-pressed={mode==='changes'} className={mode==='changes'?'active':''} onClick={()=>{setMode('changes');reset();}}>变化候选</button><button type="button" aria-pressed={mode==='facts'} className={mode==='facts'?'active':''} onClick={()=>{setMode('facts');reset();}}>当日采集证据</button></div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:12,marginTop:12}}>
  <div aria-label="情报列表" style={{minWidth:0}}>{visible.length?visible.map(x=><button key={x.id} type="button" aria-pressed={detail?.id===x.id} className="btn" style={{display:'block',width:'100%',textAlign:'left',whiteSpace:'normal',height:'auto',overflowWrap:'anywhere',marginBottom:6,padding:10}} onClick={()=>setSelected(x.id)}><small className="muted">{x.source} · {precision[x.precision]} {x.date.slice(0,10)}</small><div>{x.title}</div></button>):<p className="empty">{emptyMessage(data,Boolean(topic||query.trim()),mode==='changes')}</p>}
  <div className="plugin-controls"><button className="btn" disabled={current===0} onClick={()=>{setPage(current-1);setSelected('');}}>上一页</button><span>{current+1} / {count} · {items.length} 条</span><button className="btn" disabled={current+1>=count} onClick={()=>{setPage(current+1);setSelected('');}}>下一页</button></div></div>
  <article className="panel" aria-label="情报详情" style={{minWidth:0,overflowWrap:'anywhere'}}>{detail?<><small className="muted">{detail.source} · {mode==='changes'?'变化候选':'采集时点证据'}</small><h3>{detail.title}</h3><p>{precision[detail.precision]}：{detail.precision==='day'?detail.date:dateTime(detail.date)}</p><p>采集时间：{dateTime(detail.observedAt)}</p>{detail.detail&&<p style={{whiteSpace:'pre-wrap'}}>{detail.detail}</p>}{mode==='changes'&&<p>{detail.state==='reviewed'?'已人工确认':detail.state==='pending'?'待人工确认':'确认状态未知'}</p>}<h4>官方来源</h4>{detail.links.map(l=><p key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a></p>)}<p className="muted">候选为索引变化；官方来源可能继续更新。请独立核查政策生效与账户权益。</p></>:<p className="muted">选择一条情报查看详情。</p>}</article></div>
  <details><summary>当日各来源状态</summary>{data.digest.sources.length?<ul>{data.digest.sources.map(s=><li key={s.source}>{s.source} · {sourceStates[s.state]}</li>)}</ul>:<p>暂无来源观测。</p>}</details></>:null}
 </section>;
}
