'use client';
import {useState,useRef,useEffect} from 'react';
import {CalendarClock,RefreshCw} from 'lucide-react';
import type {ScheduleSettingsSnapshot} from '@/src/supervisor/kernel-schedule-settings';
type Plan={revision:string;priorGrantId:string|null;scope:'daily-local-inbox';cron:string;timezone:string};
const installations={enabled:'已启用',disabled:'已停用',missing:'未安装',unconfirmed:'待核查'};
const outcomes={running:'执行记录未终结',cancelled:'已取消',unconfirmed:'结果未确认',succeeded:'已完成','claimed-no-receipt':'已占用日期，尚无任务收据'};
export default function KernelScheduleSettings(){
 const [data,setData]=useState<ScheduleSettingsSnapshot|null>(null),[loading,setLoading]=useState(true),[readError,setReadError]=useState(''),[opError,setOpError]=useState(''),[notice,setNotice]=useState('');
 const [plan,setPlan]=useState<Plan|null>(null),[revokeId,setRevokeId]=useState<string|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false);
 const alive=useRef(false),readVersion=useRef(0),operation=useRef(false),epoch=useRef(0);
 const healthy=!!data&&!readError,grant=data?.grant,approved=grant?.state==='approved',canApprove=healthy&&data?.installation==='enabled'&&!approved;
 function clearConfirmation(){setPlan(null);setRevokeId(null);setConfirmed(false);}
 async function load(){
  // A completed action must supersede an older in-flight read.
  const version=++readVersion.current;
  const current=()=>alive.current&&readVersion.current===version;
  setLoading(true);
  try{
   const res=await fetch('/api/kernel-schedule',{cache:'no-store'});if(!res.ok)throw Error('调度状态暂不可读取');
   const next=await res.json() as ScheduleSettingsSnapshot;
   if(current()){setData(next);setReadError('');}
  }catch(e){if(current()){epoch.current++;clearConfirmation();setReadError(e instanceof Error?e.message:'调度查询失败');}}
  finally{if(current())setLoading(false);}
 }
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;epoch.current++;};},[]);
 async function post(body:unknown){
  const res=await fetch('/api/kernel-schedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!res.ok)throw Error('调度操作未确认，请刷新并核查。');
  return res.json();
 }
 async function perform(body:unknown,done:(result:any)=>void){
  if(operation.current||!healthy)return;
  operation.current=true;setBusy(true);setOpError('');setNotice('');
  const generation=epoch.current;
  try{const result=await post(body);if(alive.current&&generation===epoch.current)done(result);}
  catch(e){if(alive.current){clearConfirmation();setOpError(e instanceof Error?e.message:'调度操作未确认');}}
  finally{operation.current=false;if(alive.current){setBusy(false);void load();}}
 }
 function preview(){
  if(!canApprove||busy)return;
  clearConfirmation();
  void perform({action:'preview'},result=>setPlan(result as Plan));
 }
 function approve(){
  if(!canApprove||!plan||!confirmed||busy)return;
  const p=plan;clearConfirmation();
  void perform({action:'approve',revision:p.revision,priorGrantId:p.priorGrantId,confirm:'daily-local-inbox'},()=>setNotice('日报授权已保存；请核实本机 Worker 已启动。'));
 }
 function revoke(){
  if(!healthy||!revokeId||grant?.id!==revokeId||grant.state!=='approved'||busy)return;
  const id=revokeId;clearConfirmation();
  void perform({action:'revoke',grantId:id,confirm:id},()=>setNotice('授权已撤销；已提交的内容保留，Worker 需核实停止。'));
 }
 const approvalLabel=!grant?'未授权':grant.state==='revoked'?'已撤销':grant.current?'已授权':'授权已失效或待核查';
 return <section className="panel" aria-label="每日情报调度设置">
 <div className="toolbar"><div><h2><CalendarClock size={18}/> 每日情报调度</h2><p className="muted">每天 08:00（北京时间），08:00–08:59 接受当日执行；错过不补跑。</p></div><button className="btn" disabled={loading} onClick={()=>void load()}><RefreshCw size={15}/>刷新调度</button></div>
 {readError&&<p role="alert" className="alert error">{readError}；保留已有快照，调度操作已暂停。</p>}
 {opError&&<p role="alert" className="alert error">{opError}</p>}
 {notice&&<p role="status" className="alert info">{notice}</p>}
 {data?<div className="table-scroll"><table className="plugin-table"><tbody>
 <tr><th>授权状态</th><td>{approvalLabel}</td><th>插件状态</th><td>{installations[data.installation]}</td></tr>
 <tr><th>授权范围</th><td>{grant?.scope==='daily-local-inbox'?'采集、日报归档、站内收件箱和情报页面':grant?.scope==='refresh'?'旧版仅情报刷新':'—'}</td><th>Worker 观察</th><td>{data.workerLock?'检测到进程锁，运行状态待核实':'未检测到进程锁'}</td></tr>
 <tr><th>最近占用日期</th><td>{grant?.lastDay??'—'}</td><th>任务收据结果</th><td>{grant?.lastOutcome?outcomes[grant.lastOutcome]:'—'}</td></tr>
 </tbody></table></div>:<p className="muted" aria-busy={loading}>读取调度状态…</p>}
 <div className="toolbar"><button className="btn primary" disabled={!canApprove||busy||!!plan||!!revokeId} onClick={preview}>授权每日情报</button>{approved&&<button className="btn" disabled={!healthy||busy||!!revokeId||!!plan} onClick={()=>setRevokeId(grant.id)}>撤销调度授权</button>}</div>
 {plan&&<div className="alert info"><strong>确认每日情报授权</strong><p>允许每天自动采集、归档日报、写入本机收件箱及刷新情报页面。授权绑定当前安装版本，停用或重装后须重新授权。外部通知未启用。</p><label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> 我确认每日自动采集及写入本机日报与收件箱</label><div><button className="btn primary" disabled={!canApprove||!confirmed||busy} onClick={approve}>确认授权</button> <button className="btn" onClick={clearConfirmation}>返回设置</button></div></div>}
 {revokeId&&<div className="alert info"><strong>确认撤销调度授权</strong><p>停止后续授权执行；已进入提交阶段的任务可能已完成，正在采集的网络请求可能自然结束。保留已有数据。</p><button className="btn" disabled={!healthy||busy||grant?.id!==revokeId||!approved} onClick={revoke}>确认撤销</button> <button className="btn" onClick={clearConfirmation}>返回设置</button></div>}
 <p className="muted">授权状态、进程锁和任务收据独立显示。启动及停止本机 Worker 仍由部署命令控制；页面授权不会启动进程。请勿通过反向代理或公网暴露。</p>
 </section>;
}
