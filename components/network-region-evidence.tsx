'use client';
import type {NetworkReport} from '@/plugins/network-diagnostics/src/diagnostics';
import type {AsnHop} from '@/plugins/network-diagnostics/src/asn-evidence';
import type {RemoteProbe} from '@/plugins/network-diagnostics/src/globalping';
import styles from './network-visuals.module.css';
type Open=(d:{title:string;value:unknown})=>void;
const probeStatus:Record<RemoteProbe['status'],string>={finished:'采集返回',failed:'失败',offline:'离线','in-progress':'未完成',invalid:'响应无效'};
const reportStatus={finished:'采集返回',partial:'部分返回',failed:'失败'} as const;
const countries:Record<string,string>={HK:'香港',SG:'新加坡',JP:'日本'};
const sourceLabels:Record<AsnHop['source'],string>={RIPEstat:'RIPEstat 起源 ASN',Globalping:'Globalping 返回',unconfirmed:'未确认'};
const ms=(v:number|null)=>v===null?'未确认':v.toFixed(1)+' ms';
const probeName=(p:RemoteProbe)=>[countries[p.country]??p.country,p.city,p.network].filter(Boolean).join(' · ')||'地区未确认';
export default function NetworkRegionEvidence({report,open}:{report:NetworkReport;open:Open}){
 const remote=report.globalping,asn=report.asn;
 return <div className={styles.dashboard} aria-label="地区与 ASN 证据">
  <section className={styles.section} aria-label="Globalping 地区探针">
   <header><h3>Globalping 地区探针</h3>{remote&&<span className="muted">{remote.target} · {remote.type} · {reportStatus[remote.state]}</span>}</header>
   {!remote?<p className="muted">暂无地区探针收据。路由检测中可明确授权 Globalping；测量可能公开。</p>:<>
    <div className={styles.evidenceSummary}><span>请求地区：{remote.locations.map(l=>[countries[l.country??'']??l.country,l.asn?'AS'+l.asn:l.network].filter(Boolean).join(' ')).join('、')||'未确认'}</span><span>已返回 {remote.probes.length} / {remote.expected??'未确认'} · 采集返回 {remote.probes.filter(p=>p.status==='finished').length}</span></div>
    {remote.reason&&<p className="muted">采集状态原因：{remote.reason}</p>}
    {!remote.probes.length&&<p className="muted">暂无返回探针。请求地区仅表示选择条件。</p>}
    <div className={styles.probeGrid}>{remote.probes.map((p,i)=>{
      const last=p.hops.at(-1),avg=last?.rtts.length?last.rtts.reduce((a,b)=>a+b,0)/last.rtts.length:null;
      return <article key={i} className={styles.probeCard}><header><strong>{probeName(p)}</strong><span data-tone={p.status==='finished'?'ok':p.status==='failed'||p.status==='invalid'?'failed':'unknown'}>{probeStatus[p.status]}</span></header>
       <dl className={styles.probeMetrics}><div><dt>探针 ASN</dt><dd>{p.asn===null?'未确认':'AS'+p.asn}</dd></div><div><dt>已返回跳数</dt><dd>{p.hops.length}</dd></div><div><dt>{remote.type==='ping'?'Ping 平均 RTT':'末跳返回样本均值'}</dt><dd>{ms(remote.type==='ping'?p.stats?.avg??null:avg)}</dd></div></dl>
       {p.failureSource&&<p className="muted">失败来源：{p.failureSource}</p>}
       <button type="button" className="btn" onClick={()=>open({title:'地区探针 · '+probeName(p),value:p})}>探针详情</button>
      </article>;
    })}</div>
    {remote.probes.filter(p=>p.hops.length>0).map((p,i)=>{
      const rows=p.hops.map(h=>({hop:h,avg:h.rtts.length?h.rtts.reduce((a,b)=>a+b,0)/h.rtts.length:null}));
      const max=Math.max(1,...rows.map(r=>r.avg??0));
      return <div key={i} className={styles.remotePath}><h4>{probeName(p)} · 逐跳返回 RTT</h4><p className={styles.regionScrollHint}>横向滚动查看 ASN、样本数与 RTT</p><div className={styles.scroll} role="region" aria-label={probeName(p)+' 逐跳样本'} tabIndex={0}><table className={styles.remoteTable}><thead><tr><th>跳数 / IP</th><th>ASN</th><th>样本数</th><th>返回样本均值 (ms)</th></tr></thead><tbody>{rows.map(({hop,avg})=><tr key={hop.index}><td><button type="button" onClick={()=>open({title:probeName(p)+' · 第 '+hop.index+' 跳',value:hop})}>{hop.index} · {hop.ip??'未回应'}</button></td><td>{hop.asn.map(a=>'AS'+a).join(' / ')||'未确认'}</td><td>{hop.rtts.length}</td><td><div className={styles.remoteBar}><span className={styles.track} aria-hidden="true">{avg!==null&&<i style={{width:avg/max*100+'%'}}/>}</span><span>{ms(avg)}</span></div></td></tr>)}</tbody></table></div></div>;
    })}
    <p className="muted">地区取自实际返回的探针信息。均值仅使用该跳已返回的 RTT 样本；末跳均值不代表目标可达性或本机回程。</p>
   </>}
  </section>
  <section className={styles.section} aria-label="ASN 逐跳归属证据">
   <header><h3>ASN 逐跳归属</h3>{asn&&<span className="muted">RIPEstat {asn.lookupEnabled?'已授权':'未授权'} · 查询 {asn.queried} / {asn.eligible}</span>}</header>
   {!asn?<p className="muted">暂无 ASN 归属收据。</p>:<>
    {!asn.paths.length&&<p className="muted">暂无带逐跳记录的路径。</p>}
    {asn.paths.map((p,i)=><article className={styles.remotePath} key={i}><header><h4>{p.label}</h4><span className="muted">{p.target} · {p.hops.length} 跳</span></header>
      {p.hops.length>1&&<p className={styles.regionScrollHint}>横向滚动查看全部 {p.hops.length} 跳</p>}<div className={styles.scroll} role="region" aria-label={p.label+' ASN 路径'} tabIndex={0}><div className={styles.asnPath}>{p.hops.map(h=><button key={h.hop} type="button" data-source={h.source} onClick={()=>open({title:p.label+' · 第 '+h.hop+' 跳归属',value:{...h,lookup:asn.lookups.find(r=>r.ip===h.ip)?.result??null}})}>
       <small>TTL {h.hop}</small><strong>{h.asns.map(a=>'AS'+a).join(' / ')||'未确认'}</strong><span>{h.networks.join(' / ')||h.ip||'未回应'}</span><small>{sourceLabels[h.source]}</small></button>)}</div></div>
     </article>)}
    <p className="muted">逐跳归属保留多个 ASN 与证据来源。起源 ASN 仅表示地址归属证据；商业线路等级及回程均未确认。</p>
   </>}
  </section>
 </div>;
}
