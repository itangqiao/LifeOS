'use client';
import {useState} from 'react';
import NetworkVisuals,{NetworkStages} from './network-visuals';
import styles from './network-visuals.module.css';
import type {ProductRequest,ProductResult,StageEvent} from '@/plugins/network-diagnostics/src/product-probe';
import type {Result} from '@/plugins/network-diagnostics/src/diagnostics';
function evidence<T>(r:Result<T>,format:(x:T)=>string){return r.status==='ok'?'成功 · '+r.elapsedMs+' ms · '+format(r.value):(r.status==='failed'?'失败':'未确认')+' · '+r.reason+' · '+r.elapsedMs+' ms';}
const labels={basic:'基础检测',proxy:'代理质量',route:'路由与地区探针'} as const;
/** Host supplies an authorized transport and real receipts. Missing transport disables execution. */
export default function NetworkProduct({start,prepare,busy=false,events=[],result=null,error='',status='',cancel,cancelBusy=false}:{start?:(request:ProductRequest)=>void;prepare?:(request:ProductRequest)=>Promise<ProductRequest|null>;busy?:boolean;events?:StageEvent[];result?:ProductResult|null;error?:string;status?:string;cancel?:()=>void;cancelBusy?:boolean}){
 const [kind,setKind]=useState<ProductRequest['kind']>('basic'),[protocol,setProtocol]=useState<'http'|'socks5h'>('http'),[port,setPort]=useState('7890'),[tool,setTool]=useState<'mtr'|'nexttrace'|'both'>('mtr'),[family,setFamily]=useState<4|6>(4),[remote,setRemote]=useState(false),[asn,setAsn]=useState(false),[pending,setPending]=useState<ProductRequest|null>(null),[preparing,setPreparing]=useState(false);
 const valid=/^\d{1,5}$/.test(port)&&Number(port)>=1&&Number(port)<=65535;
 const report=result?.report;
 const rows=events.length?events:result?.events??[];
 async function preview(){if(busy||preparing||!start)return;let request:ProductRequest;if(kind==='basic')request={kind};else if(kind==='proxy'&&valid)request={kind,protocol,port:Number(port)};else if(kind==='route')request={kind,tool,family,remote,asn};else return;setPreparing(true);try{setPending(prepare?await prepare(request):request);}finally{setPreparing(false);}}
 return <section className={"panel "+styles.workspace} aria-label="网络诊断">
 <div className="toolbar"><div><h2>网络诊断中心</h2><p className="muted">执行主机观测 · 结果含私有网络信息 · 请勿共享</p></div><span>{report?'最近结果 '+new Date(report.checkedAt).toLocaleString('zh-CN'):'暂无检测记录'}</span></div>
 <details className={styles.controls} open={!report||busy||!!pending||preparing}><summary>检测配置</summary><div className="tabs" role="group" aria-label="检测类型">{(Object.keys(labels) as ProductRequest['kind'][]).map(k=><button key={k} className={kind===k?'active':''} aria-pressed={kind===k} disabled={busy||preparing||!!pending} onClick={()=>setKind(k)}>{labels[k]}</button>)}</div>
 <fieldset disabled={busy||preparing||!!pending}><legend>检测参数</legend>
 {kind==='basic'&&<p>读取执行主机网卡、网关与 DNS，并检测 Cloudflare IPv4/IPv6 TLS 与公网出口。</p>}
 {kind==='proxy'&&<><label>代理协议 <select value={protocol} onChange={e=>setProtocol(e.target.value as typeof protocol)}><option value="http">HTTP CONNECT</option><option value="socks5h">SOCKS5h</option></select></label> <label>本机端口 <input inputMode="numeric" value={port} onChange={e=>setPort(e.target.value)}/></label><p>仅测试 127.0.0.1 指定端口，对照直连与固定目标 HTTPS；每路径、每目标两次。</p></>}
 {kind==='route'&&<><label>工具 <select value={tool} onChange={e=>setTool(e.target.value as typeof tool)}><option value="mtr">MTR</option><option value="nexttrace">NextTrace</option><option value="both">两者</option></select></label> <label>地址族 <select value={family} onChange={e=>setFamily(e.target.value==='6'?6:4)}><option value={4}>IPv4</option><option value={6}>IPv6</option></select></label><p>本机固定公共 DNS 目标；仅使用已安装工具。远程探针固定 IPv4 目标。</p><label><input type="checkbox" checked={remote} onChange={e=>setRemote(e.target.checked)}/>允许 Globalping（香港、新加坡、日本；测量可能公开）</label> <label><input type="checkbox" checked={asn} onChange={e=>setAsn(e.target.checked)}/>允许向 RIPEstat 查询逐跳公共 IP</label></>}
 </fieldset></details>
 <button className="btn primary" disabled={!start||busy||preparing||!!pending||(kind==='proxy'&&!valid)} onClick={()=>void preview()}>开始检测</button>
 {!start&&<p role="status" className="muted">当前执行不可用，请核查本机任务状态。</p>}
 {pending&&<div className="alert info"><strong>确认 {labels[pending.kind]}</strong><p>检测将对固定公共目标发出网络请求；目标可观察来源 IP。结果将保存在当前执行主机的私有任务收据。确认参数：{JSON.stringify(pending)}</p><button className="btn primary" disabled={!start||busy} onClick={()=>{const request=pending;setPending(null);start?.(request);}}>确认执行</button> <button className="btn" onClick={()=>setPending(null)}>取消</button></div>}
 {preparing&&<p role="status">正在读取服务端确认参数…</p>}{busy&&<p role="status">任务正在执行或状态待确认，请勿重复提交。</p>}{status&&<p role="status">{status}</p>}{cancel&&<button className="btn" disabled={cancelBusy} onClick={cancel}>{cancelBusy?'正在提交取消':'取消检测'}</button>}{error&&<p className="alert error" role="alert">{error}</p>}
 {!!rows.length&&<details className={styles.progress} open={busy||!report}><summary>检测阶段记录（{new Set(rows.map(r=>r.stage)).size}）</summary><NetworkStages events={rows}/></details>}
 {result&&!status&&<p role="status">采集状态：{result.state==='completed'?'已返回（各探测成功情况见证据）':result.state==='partial'?'部分阶段异常':result.state==='cancelled'?'已取消，未发布报告':'采集失败'}</p>}
 {!report&&!busy&&<section className={styles.section}><h3>暂无检测结果</h3><p className="muted">选择检测类型并确认执行，结果会显示在此处。</p></section>}
 {report&&<><NetworkVisuals key={report.checkedAt} report={report}/><details className={styles.evidence}><summary>查看原始检测明细</summary>
 <h3>本机连接</h3><p>{report.platform} · {report.target} · DNS {report.dnsServers.join('、')||'未发现'}</p>
 <div className="table-scroll"><table className="plugin-table"><thead><tr><th>地址族</th><th>默认网关</th><th>DNS</th><th>直连 TLS</th></tr></thead><tbody>{report.families.map(f=><tr key={f.family}><td>IPv{f.family}</td><td>{evidence(f.gateway,v=>v.map(g=>(g.gateway??'未知')+' / '+(g.interface??'未知')).join('；')||'无默认路由')}</td><td>{evidence(f.dns,v=>v.join('、'))}</td><td>{evidence(f.tls,v=>v.address)}</td></tr>)}</tbody></table></div>
 <details><summary>网卡地址（{report.interfaces.length}）</summary><div className="table-scroll"><table className="plugin-table"><thead><tr><th>网卡</th><th>地址族</th><th>地址 / CIDR</th></tr></thead><tbody>{report.interfaces.map((x,i)=><tr key={i}><td>{x.name}</td><td>IPv{x.family}</td><td>{x.cidr??x.address}</td></tr>)}</tbody></table></div></details>
 <h3>出口与代理</h3><p>HTTP CONNECT：{evidence(report.proxy.connect,v=>String(v.statusCode))}；隧道 TLS：{evidence(report.proxy.tls,()=> '证书已验证')}</p>
 <div className="table-scroll"><table className="plugin-table"><thead><tr><th>路径</th><th>HTTPS 证据</th><th>观测出口 / 节点</th></tr></thead><tbody>{report.quality?.map((q,i)=><tr key={i}><td>{q.label}</td><td>{evidence(q.result,v=>v.httpStatus+' / '+v.totalMs+' ms')}</td><td>{q.result.status==='ok'&&q.result.value.observed?q.result.value.observed.ip+' / '+(q.result.value.observed.colo??'未知'):'未确认'}</td></tr>)}</tbody></table></div>
 {!!report.series?.length&&<><h3>多目标采样</h3><div className="table-scroll"><table className="plugin-table"><thead><tr><th>目标 / 路径</th><th>成功 / 失败 / 未确认</th><th>中位 HTTPS 耗时</th></tr></thead><tbody>{report.series.map(s=><tr key={s.target+s.path}><td>{s.target} / {s.path}</td><td>{s.summary.successful} / {s.summary.failed} / {s.summary.unavailable}</td><td>{s.summary.medianMs===null?'未确认':s.summary.medianMs+' ms'}</td></tr>)}</tbody></table></div><p className="muted">HTTPS 累计耗时与成功率；ICMP 丢包与链路长期质量需独立测量。</p></>}
 {!!report.traces?.length&&<><h3>本机路由</h3>{report.traces.map(t=><article key={t.tool}><p>{t.tool} · {t.target} · {evidence(t.result,v=>v.destination)}</p>{t.result.status==='ok'&&<div className="table-scroll"><table className="plugin-table"><thead><tr><th>TTL</th><th>节点</th><th>丢包</th><th>平均 RTT</th></tr></thead><tbody>{t.result.value.hops.map(h=><tr key={h.ttl}><td>{h.ttl}</td><td>{h.ip??'未回应'}</td><td>{h.loss===null?'未确认':h.loss+'%'}</td><td>{h.averageMs===null?'未确认':h.averageMs+' ms'}</td></tr>)}</tbody></table></div>}</article>)}</>}
 {report.globalping&&<><h3>地区探针</h3><p>{report.globalping.state} · {report.globalping.target} · {report.globalping.reason??''}</p>{report.globalping.probes.map((p,i)=><details key={i}><summary>{p.country} {p.city} {p.network} · {p.status}</summary><p>{p.failureSource??''}</p><div className="table-scroll"><table className="plugin-table"><thead><tr><th>跳数</th><th>IP</th><th>ASN</th><th>RTT 样本</th></tr></thead><tbody>{p.hops.map(h=><tr key={h.index}><td>{h.index}</td><td>{h.ip??'未回应'}</td><td>{h.asn.join(', ')||'未确认'}</td><td>{h.rtts.join(', ')||'未确认'}</td></tr>)}</tbody></table></div></details>)}</>}
 {report.asn&&<><h3>运营商 / ASN</h3>{report.asn.paths.map((p,i)=><p key={i}>{p.label} · {p.recognized.map(x=>'AS'+x).join('、')||'未确认'}</p>)}</>}
 <p className="muted">商业线路等级与回程：未确认。独立目标侧证据尚需授权采集与匹配。</p>
 <details><summary>结构化采集证据（私有）</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(report,null,2)}</pre></details>
 </details></>}
 </section>;
}
