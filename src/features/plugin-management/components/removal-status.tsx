'use client';
import {useEffect,useState,useRef} from 'react';
type Observation={state:'idle'|'busy'|'inspection-required'|'pending';outerLocked:boolean;journalLocked:boolean;advisory:true;operationId?:string;target?:string;checkpointed?:number;total?:number;steps?:{id:string;source:'static'|'managed';checkpointed:boolean}[];data?:'keep'};
const states={idle:'当前无待处理事务',busy:'协调锁占用',pending:'存在卸载事务', 'inspection-required':'需要人工核查'};
export default function RemovalStatus(){
 const [status,setStatus]=useState<Observation|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[checked,setChecked]=useState('');
 const alive=useRef(false),inflight=useRef(false);
 async function refresh(){
  if(inflight.current)return;
  inflight.current=true;setLoading(true);
  try{
   const res=await fetch('/api/plugin-removal-status',{cache:'no-store'});
   if(!res.ok)throw Error('事务状态暂不可读取');
   const next=await res.json() as Observation;
   if(alive.current){setStatus(next);setError('');setChecked(new Date().toLocaleTimeString('zh-CN'));}
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'查询失败');}
  finally{inflight.current=false;if(alive.current)setLoading(false);}
 }
 useEffect(()=>{alive.current=true;void refresh();const timer=setInterval(()=>void refresh(),5000);return()=>{alive.current=false;clearInterval(timer);};},[]);
 const done=status?.checkpointed??0,total=status?.total??0;
 return <section className="panel table-panel" aria-label="卸载事务状态">
 <div className="toolbar"><div><h2>卸载事务状态</h2><p className="muted">本机只读观察 · 每 5 秒刷新</p></div><button className="btn" disabled={loading} onClick={()=>void refresh()}>刷新事务</button></div>
 {loading&&!status?<div aria-label="加载事务" aria-busy="true" className="plugin-skeleton">{[0,1,2].map(i=><div key={i}/>)}</div>:null}
 {error&&<div role="alert" className="alert error">{error}{status?'；下方保留上次快照。':''}</div>}
 {status&&<><div className="toolbar"><strong role="status">{states[status.state]}</strong><small className="muted">观察于 {checked}</small></div>
 <p className="muted">协调锁：{status.outerLocked?'存在':'未观察到'} · 日志锁：{status.journalLocked?'存在':'未观察到'}。锁存在时需确认实际持有者。</p>
 {status.state==='pending'&&<><div className="panel"><h3>目标：{status.target}</h3><p>已确认检查点 {done} / {total} · 业务数据：保留</p><progress aria-label="卸载检查点进度" value={done} max={Math.max(1,total)} style={{width:'100%'}}/><p className="muted">事务 ID：{status.operationId}。实际删除可能领先一个检查点。</p></div>
 <div className="table-scroll"><table className="plugin-table"><thead><tr><th scope="col">步骤</th><th scope="col">插件</th><th scope="col">来源</th><th scope="col">持久检查点</th></tr></thead><tbody>{status.steps?.map((s,i)=><tr key={s.id}><td>{i+1}</td><td>{s.id}</td><td>{s.source==='static'?'静态':'动态'}</td><td>{s.checkpointed?'已确认':'待确认'}</td></tr>)}</tbody></table></div></>}
 {status.state!=='idle'&&<div className="alert info"><strong>恢复指引</strong><p>先核实所有写入者、运行收据、容器及遗留锁；在可信本机使用下列命令查询详细状态。确认无活动持有者后按实际证据处理遗留工件，再使用 CLI 的 resume 命令。</p><pre className="plugin-source">node --experimental-strip-types scripts/plugin-catalog-removal.ts status</pre><p>此页面仅展示检查点，实际恢复需要本机显式确认。</p></div>}
 </>}
 </section>;
}
