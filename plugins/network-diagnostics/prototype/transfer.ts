import { draftFromRequest,type Draft } from '../src/job-editor.ts';
import { parseDiagnosticRequest } from '../src/job-plan.ts';
import { parseHistory,type HistorySnapshot } from '../src/history.ts';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const enc=(x:unknown)=>escape(String(x??'—'));
export function exportConfig(raw:unknown):string{return JSON.stringify(parseDiagnosticRequest(raw),null,2);}
export function importConfig(text:string):Draft{
 if(Buffer.byteLength(text)>4096)throw Error('Config too large');
 return draftFromRequest(JSON.parse(text));
}
export function importEvidence(text:string):HistorySnapshot{
 if(Buffer.byteLength(text)>32*1024)throw Error('Evidence too large');
 return parseHistory(JSON.parse(text));
}
export function decodeJsonField(body:string):string{
 const fields=new URLSearchParams(body);
 if([...fields.keys()].length!==1||!fields.has('json'))throw Error('Invalid form');
 return fields.get('json')!;
}
function table(headers:string[],rows:unknown[][]):string{
 return rows.length?'<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+enc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+enc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p>本快照没有该类记录。</p>';
}
function shell(title:string,body:string):string{
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+enc(title)+'</title><style>body{font:14px/1.6 system-ui,sans-serif;margin:0;padding:18px;background:#f4f6f8;color:#1e293b}main{max-width:1100px;margin:auto}section{background:white;border:1px solid #dce2e9;border-radius:8px;padding:16px;margin:12px 0;min-width:0}h1{font-size:22px}h2{font-size:17px}nav{display:flex;flex-wrap:wrap;gap:12px}textarea{display:block;width:100%;box-sizing:border-box;min-height:180px;font:13px/1.5 monospace;margin:8px 0;padding:8px}button{padding:9px 14px}a{color:inherit}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;text-align:left}th,td{padding:8px;border-bottom:1px solid #dce2e9;overflow-wrap:anywhere}p{overflow-wrap:anywhere}@media(prefers-color-scheme:dark){body{background:#111827;color:#e5e7eb}section{background:#1f2937}}</style></head><body><main><h1>'+enc(title)+'</h1><nav><a href="/">诊断配置</a><a href="/config/import">导入配置</a><a href="/evidence">检查历史证据</a></nav>'+body+'</main></body></html>';
}
export function renderTransfer(kind:'config'|'evidence',error=false,snapshot?:HistorySnapshot):string{
 const config=kind==='config',title=config?'导入任务配置':'检查历史证据';
 const form='<section><p>'+ (config?'粘贴规范任务 JSON（4 KiB 以内），恢复配置并重新预检。授权、任务执行、定时器均不会随配置导入。':'粘贴 CLI 生成的单份精简历史 JSON（32 KiB 以内）。仅在当前本机页面解析，文件真实性及来源未验证。请勿公开其中的 IP 或档案信息。')+'</p>'+(error?'<p role="alert">JSON 格式、大小或字段校验失败，请检查输入。</p>':'')+'<form method="post" action="'+(config?'/config/import':'/evidence')+'" autocomplete="off"><label for="json">'+(config?'任务配置 JSON':'历史快照 JSON')+'</label><textarea id="json" name="json" maxlength="'+(config?4096:32768)+'" required></textarea><button type="submit">'+(config?'导入并预检':'检查证据')+'</button></form></section>';
 let detail='';
 if(!config&&snapshot){
  const s=snapshot;
  detail='<section><h2>导入证据详情</h2><p>操作者提供 · 未签名、未验证来源 · '+enc(s.profile)+' · '+enc(s.checkedAt)+'</p><h3>HTTPS 质量</h3>'+table(['目标','路径','端口','成功 / 失败 / 未确认','成功率','中位耗时 (ms)'],s.points.map(p=>[p.target,p.path,p.port,p.successful+' / '+p.failed+' / '+p.unavailable,p.successful+p.failed?Math.round(p.successful/(p.successful+p.failed)*1000)/10+'%':'未确认',p.medianMs]))+'<p>成功率仅以成功及失败次数为分母，未确认单列。</p><h3>出口观测</h3>'+table(['路径','端口','观测 IP'],s.egress.map(e=>[e.path,e.port,e.ip]))+'<h3>路由观测</h3>'+table(['工具','地址族','目标','记录行数','目标回应','指纹'],s.routes.map(r=>[r.tool,'IPv'+r.family,r.target,r.hops,r.responded?'已回应':'未确认',r.fingerprint.slice(0,12)]))+'<h3>监测事件</h3><p>'+enc(s.monitor?'活动异常 '+s.monitor.active.length+' 条 · 状态变化 '+s.monitor.transitions.length+' 条':'未提供监测状态')+'</p><p>精简快照仅含汇总证据，不重建逐跳原始数据或真实运行收据。未保存、未发起新探测。</p></section>';
 }
 return shell(title,form+detail);
}
