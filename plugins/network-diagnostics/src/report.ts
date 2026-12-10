import { createHash } from 'node:crypto';
import { parsePackage,type PluginPackage } from '../../../packages/plugin-sdk/src/package.ts';
import type { NetworkReport,Result } from './diagnostics.ts';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const cell=(v:unknown)=>'<td>'+escape(String(v??'—'))+'</td>';
const row=(values:unknown[])=>'<tr>'+values.map(cell).join('')+'</tr>';
const table=(headers:string[],rows:string)=>'<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
function status<T>(r:Result<T>,format:(v:T)=>string):string{
 return r.status==='ok'?'成功 · '+r.elapsedMs+' ms · '+format(r.value):
 (r.status==='failed'?'失败':'未确认')+' · '+r.reason+' · '+r.elapsedMs+' ms';
}
export function renderReport(r:NetworkReport):string{
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>网络诊断中心</title><style>body{font:14px/1.6 system-ui,sans-serif;margin:0;padding:18px;background:#f4f6f8;color:#1e293b}main{max-width:1100px;margin:auto}h1{font-size:22px;margin:0}h2{font-size:16px;margin:0 0 12px}p{margin:8px 0;overflow-wrap:anywhere}section{padding:16px;background:white;border:1px solid #e2e8f0;border-radius:8px;margin:12px 0}.meta{color:#64748b}.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:8px;border-bottom:1px solid #e2e8f0;overflow-wrap:anywhere;vertical-align:top}th{font-weight:600;background:#f1f5f9}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section{background:#1f2937;border-color:#374151}th{background:#374151}th,td{border-color:#374151}.meta{color:#a3b0c1}}</style></head><body><main><h1>网络诊断中心</h1><p class="meta">静态快照 · '+escape(r.checkedAt)+' · '+escape(r.platform)+'</p><p>观测位置为运行采集命令的主机或容器。报告包含私有网络信息，请勿公开。单目标单次测试仅提供有限证据。</p>'+
 '<section><h2>IPv4 / IPv6 直连与 DNS</h2><p>固定目标：'+escape(r.target)+' · DNS 使用 Node Resolver；TLS 使用各族首个返回 IP，验证目标证书，不走应用层显式代理。透明代理与 VPN 仍可能影响路径。</p>'+
 '<p>对照 DNS：'+escape(r.comparisonServer??'未指定')+'</p>'+table(['协议','配置 DNS','对照 DNS','TCP/TLS 443'],r.families.map(f=>row(['IPv'+f.family,status(f.dns,v=>v.join(', ')),status(f.comparisonDns,v=>v.join(', ')),status(f.tls,v=>v.address)])).join(''))+
 '<p class="meta">耗时为单次阶段耗时（含握手），不等同于 ICMP RTT、吞吐量或全网连通率。配置 DNS 失败时直连 TLS 标记未确认；对照 DNS 单独记录，不自动替换系统解析。CDN 返回地址不同属于可能的正常行为。</p></section>'+
 '<section><h2>本机网卡</h2>'+table(['网卡','协议','地址','CIDR','回环'],r.interfaces.map(i=>row([i.name,'IPv'+i.family,i.address,i.cidr,i.internal?'是':'否'])).join(''))+'<p>DNS 配置：'+escape(r.dnsServers.join(', ')||'未发现')+'</p></section>'+
 '<section><h2>默认网关</h2>'+table(['协议','查询状态','默认路由（网关 / 网卡）'],r.families.map(f=>row(['IPv'+f.family,status(f.gateway,v=>v.length+' 条'),f.gateway.status==='ok'?f.gateway.value.map(g=>(g.gateway??'直连或未知')+' / '+(g.interface??'未知')).join('; '):'—'])).join(''))+
 '<p class="meta">Linux iproute2 / macOS route；仅读取系统默认路由，未测量网关可达性。</p></section>'+
 '<section><h2>代理</h2><p>环境变量存在性：'+escape(r.proxyVariables.join(', ')||'未发现')+'</p><p>'+escape(status(r.proxy.connect,v=>'127.0.0.1:'+v.port+' CONNECT '+v.statusCode))+'</p><p>隧道 TLS：'+escape(status(r.proxy.tls,()=> '目标证书已验证'))+'</p><p class="meta">CONNECT 和隧道 TLS 分阶段计时；同一隧道验证固定目标证书。系统代理与机场长期质量留待扩展。环境变量内容及凭据均未采集。</p></section>'+
 (r.quality?.length?'<section><h2>SOCKS5 与公网出口证据</h2>'+table(['路径','探测方式','HTTP / TCP / TLS / 总耗时','观测出口 / 节点'],r.quality.map(q=>row([q.label,q.mode==='egress'?'独立 trace 请求':'HTTPS HEAD',status(q.result,v=>v.httpStatus+' / '+v.connectMs+' / '+v.tlsMs+' / '+v.totalMs+' ms'),q.result.status==='ok'&&q.result.value.observed?q.result.value.observed.ip+' (IPv'+q.result.value.observed.family+') / '+(q.result.value.observed.colo??'未知'):'—'])).join(''))+'<p class="meta">curl 仅使用指定路径；SOCKS5 由代理解析目标。时间为从请求开始累计时间，代理 TCP 连接可能仅到本机端口。出口是目标服务观察到的来源，可能经过 NAT、VPN 或代理；节点为 Cloudflare 服务节点，与运营商和回程线路不同。各路径为独立请求，未保留原始响应。</p></section>':'')+
 (r.series?.length?'<section><h2>多目标质量采样</h2>'+table(['目标 / 路径','成功 / 失败 / 未确认','HTTP 成功率','最小 / 中位 / 最大 (ms)','极差 (ms)'],r.series.map(q=>{const s=q.summary;return row([q.target+' / '+q.path,s.successful+' / '+s.failed+' / '+s.unavailable,s.successRate===null?'未确认':s.successRate+'%', [s.minMs,s.medianMs,s.maxMs].map(x=>x??'—').join(' / '),s.spreadMs]);}).join(''))+'<details><summary>逐次测量证据</summary>'+table(['目标 / 路径','序号','结果'],r.series.flatMap(q=>q.samples.map((s,i)=>row([q.target+' / '+q.path,i+1,status(s,v=>v.httpStatus+' · '+v.totalMs+' ms')]))).join(''))+'</details><p class="meta">HTTPS HEAD 独立请求；成功率以实际成功及失败次数为分母，未确认单列；极差为最大减最小请求耗时，至少两次成功才计算。与 ICMP 丢包率、抖动和长期 SLA 不等价。直连使用 curl 本机解析与强制地址族；代理端解析及透明代理可能改变路径。</p></section>':'')+
 (r.traceTools?.length?'<section><h2>路由工具准备状态</h2>'+table(['工具','版本检查'],r.traceTools.map(t=>row([t.tool,status(t.result,v=>v.version)])).join(''))+'<p class="meta">仅版本检查，尚未执行逐跳探测；权限、JSON 能力及实际兼容性待验证。</p></section>':'')+
 '<section><h2>后续观测</h2><p>NextTrace / MTR 实际逐跳探测、Globalping、运营商与回程证据、历史趋势：尚未接入。</p></section></main></body></html>';
}
export function buildNetworkPackage(report:NetworkReport,manifest:unknown):PluginPackage{
 const bytes=Buffer.from(renderReport(report),'utf8');
 return parsePackage({format:1,manifest,files:[{path:'dist/index.html',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),content:bytes.toString('base64')}]});
}
