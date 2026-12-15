'use client';
import {useEffect,useRef,useState} from 'react';
import {ProductSkeleton,ProductStatus,ProductTabs} from '@/src/components/product-ui';
import {businessAppRecipes,businessAppState} from '@/src/modules/plugin-apps';
import {deliveryConflicts,deliveryPriorities,deliveryStates,acceptanceStates,type DeliveryInput,type DeliveryRow,type DeliverySnapshot,type GithubDelivery} from '@/src/modules/plugin-delivery';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
import styles from './plugin-delivery-center.module.css';
const endpoint='/api/plugin-delivery',repo='https://github.com/itangqiao/LifeOS';
const states={todo:'待办',doing:'进行中',blocked:'阻塞',done:'已交付'},acceptance={pending:'待验收',passed:'人工验收通过',failed:'人工验收失败'};
const blank=(pluginId:string):DeliveryInput=>({pluginId,window:'',title:'',priority:'P0',state:'todo',pr:null,acceptance:'pending',evidenceSha:'',steps:'',result:''});
async function request<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{cache:'no-store',...init});const data=await r.json();if(!r.ok)throw Error(data.error??'请求失败');return data;}
const runtimeLabels={unknown:'待确认',missing:'未安装',disabled:'已停用',blocked:'依赖暂停',ready:'已启用',unsupported:'无业务页面'};
export default function PluginDeliveryCenter({snapshot}:{snapshot:ActivationSnapshot|null}){
 const [data,setData]=useState<DeliverySnapshot|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [filter,setFilter]=useState('all'),[priority,setPriority]=useState('all'),[query,setQuery]=useState(''),[plugin,setPlugin]=useState('all');
 const [draft,setDraft]=useState<{id:string|null;record:DeliveryInput;revision:number}|null>(null);
 const [tab,setTab]=useState<'task'|'github'|'acceptance'>('task');
 const [remote,setRemote]=useState<GithubDelivery|null>(null),[remoteError,setRemoteError]=useState(''),[remoteBusy,setRemoteBusy]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),serial=useRef(0),pending=useRef(false);
 const plugins=Array.from(new Map([...businessAppRecipes.map(r=>[r.id,r.name] as [string,string]),...(snapshot?.plugins??[]).map(r=>[r.id,r.name] as [string,string]),...(data?.rows??[]).map(r=>[r.pluginId,r.pluginId] as [string,string]).filter(([id])=>!businessAppRecipes.some(r=>r.id===id)&&!snapshot?.plugins.some(r=>r.id===id))]).entries());
 async function load(){if(pending.current)return;pending.current=true;setBusy(true);setError('');try{setData(await request<DeliverySnapshot>(endpoint));}catch(e){setError(e instanceof Error?e.message:'读取失败');}finally{pending.current=false;setBusy(false);}}
 useEffect(()=>{void load();const focus=()=>{if(!dialog.current?.open)void load();};window.addEventListener('focus',focus);return()=>window.removeEventListener('focus',focus);},[]);
 function open(row?:DeliveryRow){if(!data)return;const input=row?{pluginId:row.pluginId,window:row.window,title:row.title,priority:row.priority,state:row.state,pr:row.pr,acceptance:row.acceptance,evidenceSha:row.evidenceSha,steps:row.steps,result:row.result}:blank(plugin==='all'?plugins[0][0]:plugin);
 serial.current++;setRemote(null);setRemoteError('');setRemoteBusy(false);setDraft({id:row?.id??null,record:input,revision:data.revision});setTab('task');setError('');setNotice('');}
 useEffect(()=>{if(draft&&!dialog.current?.open)dialog.current?.showModal();},[draft]);
 function close(){serial.current++;dialog.current?.close();setDraft(null);setRemote(null);setRemoteBusy(false);}
 function change<K extends keyof DeliveryInput>(key:K,value:DeliveryInput[K]){
 setDraft(d=>{
  if(!d)return d;
  const next={...d.record,[key]:value};
  if((key==='pr'||key==='pluginId')&&d.id!==null&&d.record[key]!==value){
   next.acceptance='pending';next.evidenceSha='';next.steps='';next.result='';
   if(next.state==='done')next.state='todo';
  }
  return {...d,record:next};
 });
 if(key==='pr'||key==='pluginId'){serial.current++;setRemote(null);setRemoteBusy(false);setRemoteError('');}
}
 async function save(){if(!draft||pending.current)return;pending.current=true;setBusy(true);setError('');try{const result=await request<DeliverySnapshot>(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});setData(result);setNotice('交付记录已保存');close();}catch(e){setError(e instanceof Error?e.message:'保存失败');}finally{pending.current=false;setBusy(false);}}
 async function refreshGithub(){if(!draft?.record.pr||remoteBusy)return;const n=draft.record.pr,epoch=++serial.current;setRemote(null);setRemoteBusy(true);setRemoteError('');try{const r=await request<GithubDelivery>(endpoint+'?pr='+n);if(epoch===serial.current)setRemote(r);}catch(e){if(epoch===serial.current)setRemoteError(e instanceof Error?e.message:'GitHub 不可用');}finally{if(epoch===serial.current)setRemoteBusy(false);}}
 const conflicts=deliveryConflicts(data?.rows??[]);
 const rows=(data?.rows??[]).filter(r=>(plugin==='all'||r.pluginId===plugin)&&(priority==='all'||r.priority===priority)&&(filter==='all'||r.state===filter)&&(r.title+' '+r.window+' '+r.pluginId).toLowerCase().includes(query.trim().toLowerCase()));
 const record=draft?.record;
 return <section className={'panel table-panel '+styles.center} aria-label="插件交付协调">
 <div className="toolbar"><h2>交付协调</h2><div className="actions"><button className="btn" disabled={busy} onClick={()=>void load()}>刷新记录</button><button className="btn primary" disabled={!data||busy} onClick={()=>open()}>新增交付任务</button></div></div>
 <div className={styles.filters}>
 <label>插件 <select aria-label="交付插件" value={plugin} onChange={e=>setPlugin(e.target.value)}><option value="all">全部插件</option>{plugins.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <label>优先级 <select aria-label="交付优先级" value={priority} onChange={e=>setPriority(e.target.value)}><option value="all">全部</option>{deliveryPriorities.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>状态 <select aria-label="交付状态" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">全部</option>{deliveryStates.map(v=><option value={v} key={v}>{states[v]}</option>)}</select></label>
 <input aria-label="搜索交付任务" placeholder="任务 / 窗口" value={query} onChange={e=>setQuery(e.target.value)}/>
 </div>
 {error&&!draft&&<p className="alert error" role="alert">{error}</p>}{notice&&<p className="alert success" role="status">{notice}</p>}
 {!data&&busy?<ProductSkeleton label="加载交付记录"/>:<div className="table-scroll"><table className="plugin-table"><thead><tr><th>插件 / 任务</th><th>窗口</th><th>优先级</th><th>交付状态</th><th>关联 PR</th><th>验收</th><th>操作</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><strong>{r.title}</strong><small>{plugins.find(([id])=>id===r.pluginId)?.[1]??r.pluginId} · {runtimeLabels[businessAppState(snapshot,r.pluginId)]}</small></td><td>{r.window}{conflicts.has(r.id)&&<small className="muted">多窗口并行 · 需协调</small>}</td><td>{r.priority}</td><td><ProductStatus tone={r.state==='done'?'success':r.state==='blocked'?'warning':'neutral'}>{states[r.state]}</ProductStatus></td><td>{r.pr?<a href={repo+'/pull/'+r.pr} target="_blank" rel="noreferrer">#{r.pr}</a>:'未关联'}</td><td>{acceptance[r.acceptance]}</td><td><button className="btn" onClick={()=>open(r)} disabled={busy}>详情</button></td></tr>)}</tbody></table>{rows.length===0&&<p className="empty">{data?.rows.length?'没有匹配任务':'暂无交付记录；新增实际任务并关联 PR。'}</p>}</div>}
 <dialog ref={dialog} className={styles.drawer} aria-label="交付任务详情" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
 {record&&draft&&<><div className={styles.head}><h2>{draft.id?'交付任务详情':'新增交付任务'}</h2><button className="btn" onClick={close} disabled={busy}>关闭</button></div>
 <ProductTabs items={[{id:'task',label:'任务'},{id:'github',label:'GitHub'},{id:'acceptance',label:'验收'}]} value={tab} onChange={setTab} label="交付详情分类"/>
 {tab==='task'&&<div className={styles.fields}>
 <label>插件<select aria-label="插件" value={record.pluginId} onChange={e=>change('pluginId',e.target.value)}>{plugins.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <label>任务<input value={record.title} maxLength={160} onChange={e=>change('title',e.target.value)}/></label>
 <label>窗口<input value={record.window} maxLength={48} onChange={e=>change('window',e.target.value)}/></label>
 <label>优先级<select aria-label="优先级" value={record.priority} onChange={e=>change('priority',e.target.value as DeliveryInput['priority'])}>{deliveryPriorities.map(v=><option key={v}>{v}</option>)}</select></label>
 <label>交付状态<select aria-label="交付状态" value={record.state} onChange={e=>change('state',e.target.value as DeliveryInput['state'])}>{deliveryStates.map(v=><option value={v} key={v}>{states[v]}</option>)}</select></label>
 </div>}
 {tab==='github'&&<div className={styles.fields}><label>关联 PR 编号<input type="number" min={1} max={9999999} value={record.pr??''} onChange={e=>change('pr',e.target.value?Number(e.target.value):null)}/></label>
 <button className="btn" disabled={!record.pr||remoteBusy} onClick={()=>void refreshGithub()}>{remoteBusy?'查询中…':'查询 GitHub 实时状态'}</button>
 {remoteError&&<p role="alert" className="alert error">{remoteError}</p>}
 {remote&&<><strong>{remote.title}</strong><p>#{remote.pr} · {remote.state} {remote.draft?'· Draft':''} · {remote.mergeable===true?'可合并':remote.mergeable===false?'合并受阻':'合并资格未知'}</p><p>{remote.branch} → {remote.base}</p><code className={styles.sha}>{remote.head}</code><p className="muted">查询时间：{new Date(remote.checkedAt).toLocaleString('zh-CN')} · {remote.runs.length}/{remote.totalRuns} 项</p>
 {record.evidenceSha&&record.evidenceSha!==remote.head&&<p role="alert" className="alert">已记录验收提交与当前 PR head 不同，需要复核。</p>}
 {remote.runs.length===0&&<p>当前提交没有匹配的 CI 记录。</p>}
 {remote.runs.map(run=><div className={styles.run} key={run.id}><a href={repo+'/actions/runs/'+run.id} target="_blank" rel="noreferrer">{run.name}</a><span>{run.conclusion??run.status} · attempt {run.attempt}</span>{run.stepsUnavailable&&<small>浏览器步骤查询失败</small>}{run.browserSteps?.map(step=><small key={step.jobId+step.name}><a href={repo+'/actions/runs/'+run.id+'/job/'+step.jobId} target="_blank" rel="noreferrer">{step.name}</a> · {step.conclusion??'未完成'}</small>)}</div>)}
 <p className="muted">CI 步骤状态来自 GitHub 当前提交；浏览器日志、截图与真实本机验收须单独核对。</p></>}
 </div>}
 {tab==='acceptance'&&<div className={styles.fields}><label>人工验收结果<select aria-label="人工验收结果" value={record.acceptance} onChange={e=>change('acceptance',e.target.value as DeliveryInput['acceptance'])}>{acceptanceStates.map(v=><option value={v} key={v}>{acceptance[v]}</option>)}</select></label><label>验收提交 SHA<input maxLength={40} value={record.evidenceSha} onChange={e=>change('evidenceSha',e.target.value)}/></label><label>验收步骤<textarea rows={5} maxLength={1200} value={record.steps} onChange={e=>change('steps',e.target.value)}/></label><label>实际结果与证据（脱敏）<textarea rows={5} maxLength={1200} value={record.result} onChange={e=>change('result',e.target.value)}/></label></div>}
 {error&&<p role="alert" className="alert error">{error}</p>}<div className={styles.footer}><button className="btn" disabled={busy} onClick={close}>取消</button><button className="btn primary" disabled={busy||!record.title.trim()||!record.window.trim()} onClick={()=>void save()}>{busy?'保存中…':'保存记录'}</button></div></>}
 </dialog>
 </section>;
}
