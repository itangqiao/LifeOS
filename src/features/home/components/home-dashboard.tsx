'use client';
import {useEffect,useState,useRef,type FormEvent,type ReactNode} from 'react';
import {CalendarDays,CloudSun,ListTodo,Hourglass,ChartNoAxesCombined,StickyNote,Bookmark,Plus,Trash2} from 'lucide-react';
import {beijingDate,timeProgress,daysUntil,safeBookmark,type WeatherView,cities} from '../model/dashboard';
import {requestHomeWeather} from '../api/weather';
import {useHomeDashboardStorage} from '../hooks/use-home-dashboard-storage';

function Widget({name,icon,children}:{name:string;icon:ReactNode;children:ReactNode}){return <section className="panel life-widget" aria-label={name}><h2>{icon}{name}</h2>{children}</section>;}
function Calendar({now}:{now:Date|null}){
 if(!now)return <p className="muted">读取本地时间…</p>;
 const d=beijingDate(now),first=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)),offset=(first.getUTCDay()+6)%7,length=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 return <><div className="life-clock">{d.toISOString().slice(11,19)}</div><p className="muted">{d.toISOString().slice(0,10)} · 星期{'日一二三四五六'[d.getUTCDay()]} · 北京时间</p><div className="life-calendar">{['一','二','三','四','五','六','日'].map(x=><span className="muted" key={x}>{x}</span>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length},(_,i)=><span key={i} aria-current={i+1===d.getUTCDate()?'date':undefined}>{i+1}</span>)}</div></>;
}
function Weather({city,save,ready,revision}:{city:string;save:(city:string)=>void;ready:boolean;revision:number}){
 const [result,setResult]=useState<WeatherView|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);const controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[city,revision]);
 async function query(){if(busy||!city)return;const c=new AbortController();controller.current=c;setBusy(true);setError('');setResult(null);const timer=setTimeout(()=>c.abort(),12000);
 try{const v=await requestHomeWeather(city,c.signal);if(!c.signal.aborted)setResult(v);}
 catch{if(controller.current===c)setError('天气暂不可读取，请稍后重试。');}finally{clearTimeout(timer);if(controller.current===c)setBusy(false);}}
 return <><div className="life-form"><label>城市 <select aria-label="天气城市" disabled={!ready||busy} value={city} onChange={e=>{setResult(null);setError('');save(e.target.value);}}><option value="">请选择</option>{Object.entries(cities).map(([id,c])=><option value={id} key={id}>{c.name}</option>)}</select></label><button className="btn" disabled={!ready||!city||busy} onClick={()=>void query()}>{busy?'查询中…':'查询天气'}</button></div>
 {error&&<p role="alert" className="alert error">{error}</p>}{result&&result.city===city?<><div className="life-clock">{result.temperature}°C</div><p>天气代码 {result.code} · 湿度 {result.humidity}%</p><div className="life-weather-days">{result.days.map(d=><div key={d.day}><small>{d.day.slice(5)}</small><strong>{d.low}° / {d.high}°</strong><span>降水 {d.rain}%</span></div>)}</div><p className="muted life-caption">模型观测 {result.time} · 城市当地时间</p></>:<p className="muted">选择城市后主动查询。仅发送城市中心坐标。</p>}
 <small className="muted">天气来源：<a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></small></>;
}
export default function HomeDashboard({revision}:{revision:number}){
 const [now,setNow]=useState<Date|null>(null),[task,setTask]=useState(''),[goal,setGoal]=useState(''),[date,setDate]=useState(''),[name,setName]=useState(''),[url,setUrl]=useState('');
 const {data,ready,error,setError,readLocal,save}=useHomeDashboardStorage();
 useEffect(()=>{const tick=()=>setNow(new Date());tick();const t=setInterval(tick,1000);return()=>clearInterval(t);},[]);
 const [noteDraft,setNoteDraft]=useState<string|null>(null),[notePending,setNotePending]=useState(false);
 const noteSequence=useRef(0),addingRef=useRef(false);
 const [adding,setAdding]=useState(false);
 const hasNoteDraft=noteDraft!==null;
 useEffect(()=>{
  if(!hasNoteDraft)return;
  function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue='';}
  window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
 },[hasNoteDraft]);
 const taskLimitReached=data.tasks.length>=100;
 async function saveNote(note:string){
  const sequence=++noteSequence.current;
  setNoteDraft(note);setNotePending(true);
  const saved=await save(current=>({...current,note}));
  if(noteSequence.current===sequence){setNotePending(false);if(saved)setNoteDraft(null);}
 }
 async function addTask(e:FormEvent){
  e.preventDefault();const input=task;if(!input.trim()||taskLimitReached||addingRef.current)return;
  addingRef.current=true;setAdding(true);
  const record={id:crypto.randomUUID(),text:input.trim(),day:beijingDate(new Date()).toISOString().slice(0,10),done:false};
  try{if(await save(current=>current.tasks.length<100?{...current,tasks:[...current.tasks,record]}:null))setTask(value=>value===input?'':value);}finally{addingRef.current=false;setAdding(false);}
 }
 async function addGoal(e:FormEvent){
  e.preventDefault();const input=goal,day=date;if(!input.trim()||daysUntil(day,new Date())===null||data.goals.length>=50||addingRef.current)return;
  addingRef.current=true;setAdding(true);const record={id:crypto.randomUUID(),text:input.trim(),date:day};
  try{if(await save(current=>current.goals.length<50?{...current,goals:[...current.goals,record]}:null)){setGoal(value=>value===input?'':value);setDate(value=>value===day?'':value);}}finally{addingRef.current=false;setAdding(false);}
 }
 async function addLink(e:FormEvent){
  e.preventDefault();const input=name,address=url,link=safeBookmark(address);if(!link){setError('收藏地址须为有效 HTTP 或 HTTPS URL。');return;}
  if(!input.trim()||data.links.length>=50||addingRef.current)return;
  addingRef.current=true;setAdding(true);const record={id:crypto.randomUUID(),name:input.trim(),url:link};
  try{if(await save(current=>current.links.length<50?{...current,links:[...current.links,record]}:null)){setName(value=>value===input?'':value);setUrl(value=>value===address?'':value);}}finally{addingRef.current=false;setAdding(false);}
 }
 if(!ready)return <section className="life-dashboard" aria-label="生活仪表盘">
  {error?<div role="alert" className="alert error">{error}{' '}<button type="button" className="btn" onClick={readLocal}>重新读取本地记录</button></div>
   :<p role="status">正在读取本地记录…</p>}
 </section>;
 const today=now?beijingDate(now).toISOString().slice(0,10):'';
 // Sort the visible copy only. Preserve insertion order within each group and in storage.
 const tasks=data.tasks.filter(t=>t.day===today||(!t.done&&t.day<today))
  .sort((a,b)=>Number(a.done)-Number(b.done));
 const done=tasks.filter(t=>t.done).length;
 const canClearCompletedHistory=data.tasks.some(t=>t.done&&t.day<today);
 const clearCompletedHistory=canClearCompletedHistory?<button type="button" className="btn" disabled={!ready} onClick={()=>void save(current=>({...current,tasks:current.tasks.filter(t=>!t.done||t.day>=today)}))}>清理已完成历史事项</button>:null;
 const progress=now?timeProgress(now):[];
 return <section className="life-dashboard" aria-label="生活仪表盘">
 {error&&<p role="alert" className="alert error">{error}</p>}<p className="muted life-caption">个人记录保存在当前浏览器 · 天气查询需联网</p>
 <div className="life-grid">
 <Widget name="今日计划" icon={<ListTodo size={19}/>}>
  <p className="muted" role="status">
   {today&&<time dateTime={today}>{today.slice(5).replace('-','/')} · </time>}
   待办 {tasks.length-done} · 已完成 {done} / {tasks.length}
  </p><form className="life-form" onSubmit={addTask}><input aria-label="新增待办" aria-describedby={taskLimitReached?'life-task-limit':undefined} placeholder="添加一项计划" maxLength={120} value={task} onChange={e=>setTask(e.target.value)} disabled={!ready}/><button className="btn" disabled={!ready||!task.trim()||taskLimitReached||adding}><Plus size={15}/>添加</button></form>
 {taskLimitReached&&<div className="alert info"><p id="life-task-limit">计划记录已达 100 条上限（含历史记录）。{canClearCompletedHistory?'清理已完成历史事项后可继续添加。':'删除不再需要的现有事项后可继续添加。'}</p>{clearCompletedHistory}</div>}
 {!tasks.length&&<p className="empty">暂无待办事项</p>}<div className="life-items" style={{maxHeight:'min(18rem, 40dvh)',overflowY:'auto'}}>{tasks.map(t=><div key={t.id}><label><input type="checkbox" checked={t.done} disabled={!ready} onChange={e=>{const done=e.target.checked;void save(current=>({...current,tasks:current.tasks.map(x=>x.id===t.id?{...x,done}:x)}));}}/><span className={t.done?'life-done':''}>{t.text}{t.day<today&&<small>延续自 {t.day}</small>}</span></label><button className="icon-btn" aria-label={'删除待办 '+t.text} onClick={()=>void save(current=>({...current,tasks:current.tasks.filter(x=>x.id!==t.id)}))} disabled={!ready}><Trash2 size={16}/></button></div>)}</div>
 {!taskLimitReached&&clearCompletedHistory}</Widget>
 <Widget name="时间与日历" icon={<CalendarDays size={19}/>}><Calendar now={now}/></Widget>
 <Widget name="天气" icon={<CloudSun size={19}/>}><Weather city={data.city} save={city=>{void save(current=>({...current,city}));}} ready={ready} revision={revision}/></Widget>
 <Widget name="时间进度" icon={<ChartNoAxesCombined size={19}/>}><div className="life-progress">{progress.map(p=><div key={p.label}><div><span>{p.label}</span><strong>{p.percent.toFixed(1)}%</strong></div><progress max={100} value={p.percent} aria-label={p.label}/></div>)}</div></Widget>
 <Widget name="重要倒计时" icon={<Hourglass size={19}/>}><form className="life-form" onSubmit={addGoal}><input aria-label="目标名称" placeholder="目标名称" maxLength={80} value={goal} onChange={e=>setGoal(e.target.value)} disabled={!ready}/><input type="date" aria-label="目标日期" value={date} onChange={e=>setDate(e.target.value)} disabled={!ready}/><button className="btn" disabled={!ready||!goal.trim()||!date||data.goals.length>=50||adding}>添加</button></form>
 {!data.goals.length&&<p className="empty">暂无倒计时</p>}<div className="life-items">{data.goals.map(g=>{const days=now?daysUntil(g.date,now):null;return <div key={g.id}><div><strong>{g.text}</strong><small>{g.date}</small></div><strong>{days===null?'—':days===0?'今天':days>0?days+' 天':'已过 '+(-days)+' 天'}</strong><button className="icon-btn" aria-label={'删除目标 '+g.text} disabled={!ready} onClick={()=>void save(current=>({...current,goals:current.goals.filter(x=>x.id!==g.id)}))}><Trash2 size={16}/></button></div>;})}</div></Widget>
 <Widget name="便签" icon={<StickyNote size={19}/>}><textarea aria-label="个人便签" placeholder="记录想法、提醒或临时信息…" rows={6} maxLength={4000} value={noteDraft??data.note} disabled={!ready} onChange={e=>void saveNote(e.target.value)}/><p className="muted life-caption">{(noteDraft??data.note).length} / 4000 · {noteDraft===null?'自动保存':notePending?'正在保存…':<>便签尚未保存，离开页面可能丢失。<button type="button" className="btn" onClick={()=>void saveNote(noteDraft)}>重试保存便签</button><button type="button" className="btn" onClick={()=>{noteSequence.current++;setNoteDraft(null);}}>放弃草稿</button></>}</p>{noteDraft!==null&&!notePending&&<details><summary>查看已保存便签</summary><p style={{whiteSpace:'pre-wrap'}}>{data.note||'（空）'}</p></details>}</Widget>
 <Widget name="快捷收藏" icon={<Bookmark size={19}/>}><form className="life-form" onSubmit={addLink}><input aria-label="收藏名称" placeholder="名称" maxLength={80} value={name} disabled={!ready} onChange={e=>setName(e.target.value)}/><input aria-label="收藏网址" placeholder="https://…" maxLength={2048} value={url} disabled={!ready} onChange={e=>setUrl(e.target.value)}/><button className="btn" disabled={!ready||!name.trim()||!url.trim()||data.links.length>=50||adding}>添加</button></form>
 {!data.links.length&&<p className="empty">暂无收藏</p>}<div className="life-items">{data.links.map(l=><div key={l.id}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.name}</a><button className="icon-btn" aria-label={'删除收藏 '+l.name} disabled={!ready} onClick={()=>void save(current=>({...current,links:current.links.filter(x=>x.id!==l.id)}))}><Trash2 size={16}/></button></div>)}</div></Widget>
 </div></section>;
}
