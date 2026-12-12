'use client';
import {useEffect,useRef,useState} from 'react';
import {Activity,CheckCircle2,CircleAlert,Clock3,Globe,Monitor,Network,Router} from 'lucide-react';
import type {NetworkReport,Result} from '@/plugins/network-diagnostics/src/diagnostics';
import type {Hop,TraceEvidence} from '@/plugins/network-diagnostics/src/route-trace';
import type {ProductStage,StageEvent} from '@/plugins/network-diagnostics/src/product-probe';
import styles from './network-visuals.module.css';
import NetworkRegionEvidence from './network-region-evidence';

type Detail={title:string;value:unknown;hop?:Hop};
type View='overview'|'quality'|'route'|'region';
const views:Record<View,string>={overview:'连接总览',quality:'代理与多目标',route:'路由追踪',region:'地区与 ASN'};
type Tone='ok'|'failed'|'unknown';
const metric=(n:number|null|undefined,unit=' ms')=>typeof n==='number'&&Number.isFinite(n)?n+unit:'未确认';
function tone(r:Result<unknown>|undefined):Tone{return r?.status==='ok'?'ok':r?.status==='failed'?'failed':'unknown';}
function state(t:Tone){return t==='ok'?'成功':t==='failed'?'失败':'未确认';}
const names:Record<ProductStage,string>={local:'本机 / DNS / TLS',egress:'公网出口',samples:'HTTPS 采样',trace:'逐跳路由',remote:'地区探针',asn:'ASN 证据'};
export function NetworkStages({events}:{events:StageEvent[]}){
 const stages=Object.keys(names) as ProductStage[];
 const seen=stages.flatMap(stage=>{const rows=events.filter(e=>e.stage===stage);return rows.length?[{stage,first:rows[0],last:rows[rows.length-1]}]:[];});
 if(!seen.length)return null;
 return <section className={styles.section} aria-label="实际执行阶段"><header><h3>检测进度</h3><span className="muted">已记录 {seen.filter(s=>s.last.state!=='running').length} / {seen.length} 个已出现阶段</span></header><ol className={styles.stages}>{seen.map(({stage,first,last})=><li key={stage} data-state={last.state}><span>{last.state==='completed'?<CheckCircle2 size={18}/>:last.state==='failed'?<CircleAlert size={18}/>:<Clock3 size={18}/>}</span><div><strong>{names[stage]}</strong><small>{last.state==='completed'?'采集返回':last.state==='failed'?'采集异常':'执行中'}{last.state!=='running'&&first.state==='running'?' · '+metric(Date.parse(last.at)-Date.parse(first.at)):''}</small></div></li>)}</ol></section>;
}
function BarRows({rows,unit=' ms'}:{rows:{label:string;value:number|null;status?:Tone}[];unit?:string}){
 const max=Math.max(1,...rows.map(r=>r.value??0));
 return <div className={styles.bars}>{rows.map((r,i)=><div className={styles.barRow} key={i}><span>{r.label}</span><div className={styles.track} aria-hidden="true">{r.value!==null&&<i style={{width:Math.max(0,r.value/max*100)+'%'}}/>}</div><strong data-tone={r.status??'unknown'}>{r.value===null?(r.status==='failed'?'失败':'未确认'):metric(r.value,unit)}</strong></div>)}</div>;
}
function Route({trace,open}:{trace:TraceEvidence;open:(d:Detail)=>void}){
 const scroll=useRef<HTMLDivElement>(null),[width,setWidth]=useState(0);
 useEffect(()=>{const el=scroll.current;if(!el)return;const observer=new ResizeObserver(()=>setWidth(Math.floor(el.clientWidth)));observer.observe(el);return ()=>observer.disconnect();},[trace.result.status]);
 if(trace.result.status!=='ok')return <section className={styles.section}><header><h3>{trace.tool} · IPv{trace.family}</h3></header><p>{state(tone(trace.result))} · {trace.result.reason}</p></section>;
 const hops=trace.result.value.hops;
 const max=Math.max(1,...hops.map(h=>h.averageMs??0));
 const w=Math.max(width,420,32+hops.length*120),step=(w-40)/hops.length,x=(i:number)=>32+step*(i+0.5),y=(n:number)=>126-n/max*100;
 const destination={replied:'目标已回应',unreachable:'目标不可达',max_hops:'达到最大跳数',unconfirmed:'目标未确认'}[trace.result.value.destination];
 const show=(h:Hop)=>open({title:'第 '+h.ttl+' 跳 · '+(h.ip??'未回应'),value:h,hop:h});
 return <section className={styles.section} aria-label={trace.tool+' IPv'+trace.family+' 路由图'}><header><div><h3>{trace.tool==='mtr'?'MTR':'NextTrace'} · IPv{trace.family}</h3><span className="muted">{trace.target} · {destination} · {hops.length} 跳</span></div></header>
 {hops.length===0?<p className="muted">暂无逐跳记录</p>:<>
 {width>0&&w>width+1&&<p className={styles.scrollHint}>横向滚动查看全部 {hops.length} 跳 · 路径与图表同步</p>}
 <div ref={scroll} className={styles.scroll} role="region" aria-label="逐跳图表滚动区域" tabIndex={0}><div className={styles.routeCanvas} style={{width:w}}><div className={styles.hops} aria-label="实际逐跳路径">{hops.map(h=><button key={h.ttl} type="button" data-hop={h.ttl} onClick={()=>show(h)} title={h.ip??'未回应'}><Network size={20}/><strong>TTL {h.ttl}</strong><small>{h.ip??'未回应'}</small><span>{metric(h.averageMs)}</span></button>)}</div>
 <h4>逐跳平均 RTT（ms）</h4><svg className={styles.graph} viewBox={'0 0 '+w+' 160'} role="img" aria-label="逐跳平均 RTT 折线图，缺失值断开">
 {[0,0.25,0.5,0.75,1].map(t=><g key={t}><line x1="32" x2={w-12} y1={y(max*t)} y2={y(max*t)} stroke="var(--line)"/><text x="28" y={y(max*t)+4} textAnchor="end">{Math.round(max*t)}</text></g>)}
 {hops.map((h,i)=>{const prev=hops[i-1];return <g key={h.ttl}>{h.averageMs!==null&&prev&&prev.averageMs!==null&&h.ttl===prev.ttl+1&&<line x1={x(i-1)} y1={y(prev.averageMs)} x2={x(i)} y2={y(h.averageMs)} stroke="var(--primary)" strokeWidth="2"/>}{h.averageMs!==null&&<circle data-rtt-hop={h.ttl} cx={x(i)} cy={y(h.averageMs)} r="4" fill="var(--primary)"/>}<text data-axis-hop={h.ttl} x={x(i)} y="148" textAnchor="middle">{h.ttl}</text></g>;})}</svg>
 <h4>逐跳丢包率</h4><div className={styles.loss}>{hops.map(h=><button type="button" key={h.ttl} data-loss-hop={h.ttl} onClick={()=>show(h)} aria-label={'第 '+h.ttl+' 跳丢包 '+metric(h.loss,'%')}><strong>{metric(h.loss,'%')}</strong><span className={styles.lossTrack} data-missing={h.loss===null} data-zero={h.loss===0}>{h.loss!==null&&<i style={{height:Math.max(0,Math.min(100,h.loss))+'%'}}/>}</span><small>{h.ttl}</small></button>)}</div></div></div>
 <p className="muted">RTT 为执行主机至各跳的往返观测；中间节点丢包可能来自响应限速，结合后续节点与目标证据判断。回程路径未观测。</p></>}
 </section>;
}
function SampleMatrix({series,open}:{series:NonNullable<NetworkReport['series']>;open:(d:Detail)=>void}){
 const targets=[...new Set(series.map(s=>s.target))],paths=[...new Set(series.map(s=>s.path))];
 if(!series.length)return <p className="muted">暂无多目标采样。代理质量检测完成后显示实际样本。</p>;
 return <><p className={styles.matrixHint}>窄屏可横向滚动查看全部路径</p><div className={styles.scroll} role="region" aria-label="多目标检测矩阵滚动区域" tabIndex={0}><table className={styles.sampleMatrix}><thead><tr><th>目标</th>{paths.map(p=><th key={p}>{p}</th>)}</tr></thead><tbody>{targets.map(t=><tr key={t}><th>{t}</th>{paths.map(p=>{const row=series.find(s=>s.target===t&&s.path===p);return <td key={p}>{row?<button type="button" aria-label={t+' '+p+' 采样详情'} onClick={()=>open({title:t+' / '+p,value:row.summary})}><strong>{metric(row.summary.medianMs)}</strong><span>{row.summary.successful} 成功 · {row.summary.failed} 失败 · {row.summary.unavailable} 未确认</span></button>:<span className="muted">无记录</span>}</td>;})}</tr>)}</tbody></table></div><p className="muted">HTTPS 中位耗时与采样计数；缺失格表示无记录，未确认单独计数。</p></>;
}
const fieldLabels:Record<string,string>={country:'国家或地区',city:'城市',network:'网络',asn:'ASN',asns:'ASN 列表',networks:'网络归属',source:'来源',hop:'跳数',index:'跳数',rtts:'返回 RTT 样本 (ms)',stats:'统计',sent:'发送',received:'回应',loss:'丢包率 (%)',min:'最小 (ms)',avg:'平均 (ms)',max:'最大 (ms)',failureSource:'失败来源',lookup:'查询证据',prefix:'地址前缀',hops:'逐跳证据',family:'地址族',gateway:'默认路由',interface:'接口',name:'名称',address:'地址',cidr:'CIDR',internal:'回环',status:'状态',reason:'原因',elapsedMs:'耗时 (ms)',value:'结果',tls:'TLS',label:'路径',mode:'模式',result:'结果',httpStatus:'HTTP 状态码',connectMs:'连接 (ms)',tlsMs:'TLS (ms)',totalMs:'累计 (ms)',observed:'出口观测',ip:'IP',colo:'节点',attempted:'采样次数',successful:'成功',failed:'失败',unavailable:'未确认',successRate:'成功率 (%)',minMs:'最小 (ms)',medianMs:'中位 (ms)',maxMs:'最大 (ms)',spreadMs:'极差 (ms)'};
function FieldValue({value}:{value:unknown}){
 if(value===null||value===undefined)return <>未确认</>;
 if(Array.isArray(value))return value.length?<ol className={styles.detailList}>{value.map((v,i)=><li key={i}><FieldValue value={v}/></li>)}</ol>:<>无记录</>;
 if(typeof value==='object')return <dl className={styles.detailFields}>{Object.entries(value).map(([k,v])=><div key={k}><dt>{fieldLabels[k]??k}</dt><dd><FieldValue value={v}/></dd></div>)}</dl>;
 return <>{typeof value==='boolean'?(value?'是':'否'):String(value)}</>;
}
function DetailFields({detail}:{detail:Detail}){
 const h=detail.hop;
 if(!h)return <FieldValue value={detail.value}/>;
 const rows=[['TTL',h.ttl],['IP 地址',h.ip??'未回应'],['发送样本',h.sent],['丢包率',metric(h.loss,'%')],['平均 RTT',metric(h.averageMs)],['最佳 RTT',metric(h.bestMs)],['最差 RTT',metric(h.worstMs)],['RTT 标准差',metric(h.stdevMs)]];
 return <dl className={styles.detailFields}>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export default function NetworkVisuals({report}:{report:NetworkReport}){
 const dialog=useRef<HTMLDialogElement>(null),[detail,setDetail]=useState<Detail|null>(null),[view,setView]=useState<View>('overview');
 function open(d:Detail){setDetail(d);dialog.current?.showModal();}
 const f4=report.families.find(f=>f.family===4),f6=report.families.find(f=>f.family===6);
 const quality=report.quality??[];
 const families=[f4,f6];
 const checks=[{name:'默认路由',get:(f:typeof f4)=>f?.gateway,valid:(f:typeof f4):Tone=>f?.gateway.status==='ok'&&f.gateway.value.length===0?'unknown':tone(f?.gateway)},{name:'DNS 解析',get:(f:typeof f4)=>f?.dns,valid:(f:typeof f4)=>tone(f?.dns)},{name:'直连 TLS',get:(f:typeof f4)=>f?.tls,valid:(f:typeof f4)=>tone(f?.tls)}];
 return <div className={styles.dashboard} aria-label="网络诊断可视化">
 <div className={styles.resultTabs} role="group" aria-label="结果视图">{(Object.keys(views) as View[]).map(v=><button key={v} type="button" aria-pressed={view===v} onClick={()=>setView(v)}>{views[v]}</button>)}</div>
 <div className={styles.metrics}>{families.map((f,i)=><div key={i}><span>IPv{i===0?4:6} · TLS</span><strong data-tone={tone(f?.tls)}>{state(tone(f?.tls))}</strong><small>{f?.tls.status==='ok'?metric(f.tls.elapsedMs):'直连探测'}</small></div>)}<div><span>HTTPS 路径</span><strong>{quality.filter(q=>q.result.status==='ok').length} / {quality.length}</strong><small>成功 / 已采集</small></div><div><span>本机非回环地址</span><strong>{report.interfaces.filter(x=>!x.internal).length}</strong><small>{report.platform}</small></div></div>
 {view==='overview'&&<><section className={styles.section} aria-label="网络观测拓扑"><header><h3>网络观测拓扑</h3><span className="muted">逻辑观测点 · 非实际逐跳路径</span></header>
 <div className={styles.topology}>
 <button type="button" onClick={()=>open({title:'执行主机网卡',value:report.interfaces})}><Monitor size={24}/><strong>执行主机</strong><small>{report.platform}</small></button><span className={styles.link}/>
 <button type="button" onClick={()=>open({title:'默认路由',value:report.families.map(f=>({family:f.family,gateway:f.gateway}))})}><Router size={24}/><strong>默认路由</strong><small>IPv4 / IPv6</small></button><span className={styles.link}/>
 <button type="button" onClick={()=>open({title:'公网出口与探测',value:quality})}><Globe size={24}/><strong>公网观测</strong><small>{quality.length?quality.length+' 条记录':'未确认'}</small></button><span className={styles.link}/>
 <button type="button" onClick={()=>open({title:'目标 TLS',value:report.families.map(f=>({family:f.family,tls:f.tls}))})}><Activity size={24}/><strong>固定目标</strong><small>{report.target}</small></button>
 </div><p className="muted">虚线表示逻辑关系；运营商、骨干网与回程需实际路径证据。</p></section>
 <div className={styles.columns}>
 <section className={styles.section}><header><h3>IPv4 / IPv6 连通性</h3></header><table className={styles.matrix}><thead><tr><th>探测</th><th>IPv4</th><th>IPv6</th></tr></thead><tbody>{checks.map(c=><tr key={c.name}><th>{c.name}</th>{families.map((f,i)=><td key={i}><button type="button" data-tone={c.valid(f)} onClick={()=>open({title:c.name+' IPv'+(i===0?4:6),value:c.get(f)??'未确认'})}>{state(c.valid(f))}</button></td>)}</tr>)}</tbody></table></section>
 <section className={styles.section}><header><h3>DNS 解析耗时</h3><span className="muted">单次采集</span></header><BarRows rows={families.flatMap((f,i)=>[{label:'IPv'+(i===0?4:6)+' 系统 DNS',value:f?.dns.status==='ok'?f.dns.elapsedMs:null,status:tone(f?.dns)},...(report.comparisonServer?[{label:'IPv'+(i===0?4:6)+' 对照 DNS',value:f?.comparisonDns.status==='ok'?f.comparisonDns.elapsedMs:null,status:tone(f?.comparisonDns)}]:[])])}/></section></div></>}
 {view==='quality'&&<section className={styles.section}><header><h3>直连与代理 HTTPS 耗时</h3><span className="muted">累计 HTTPS · 非 ICMP RTT</span></header>{quality.length?<BarRows rows={quality.map(q=>({label:q.label,value:q.result.status==='ok'?q.result.value.totalMs:null,status:tone(q.result)}))}/>:<p className="muted">暂无 HTTPS 观测。</p>}
 <h4>多目标检测矩阵</h4><SampleMatrix series={report.series??[]} open={open}/></section>}
 {view==='route'&&(report.traces?.length?report.traces.map(t=><Route key={t.tool+'-'+t.family} trace={t} open={open}/>):<section className={styles.section}><h3>暂无逐跳观测</h3><p className="muted">选择路由与地区探针并确认执行后查看实际结果。</p></section>)}
 {view==='region'&&<NetworkRegionEvidence report={report} open={open}/>}
 <dialog ref={dialog} className={styles.drawer} aria-label="网络节点详情" onClose={()=>setDetail(null)}><header><h3>{detail?.title}</h3><button type="button" className="btn" autoFocus onClick={()=>dialog.current?.close()}>关闭</button></header><p className="muted">采集证据 · 私有</p>{detail&&<><DetailFields detail={detail}/><details className={styles.evidence}><summary>原始证据 JSON</summary><pre>{JSON.stringify(detail.value,null,2)}</pre></details></>}</dialog>
 </div>;
}
