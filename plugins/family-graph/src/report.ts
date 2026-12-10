import { createHash } from 'node:crypto';
import { parsePackage, type PluginPackage } from '../../../packages/plugin-sdk/src/package.ts';
import { type Family, type Relation } from './model.ts';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const quote=(s:string)=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
export function familyDot(family:Family):string {
  const ids=new Map(family.people.map((p,i)=>[p.id,'n'+i]));
  const rows=['digraph family {','graph [rankdir=TB,bgcolor="white",pad="0.25",nodesep="0.35",ranksep="0.5"];','node [shape=box,style="rounded,filled",fontname="Noto Sans CJK SC",fontsize=12,color="#b8c7d8",fillcolor="#eef4fa"];','edge [fontname="Noto Sans CJK SC",fontsize=10,color="#64748b"];'];
  for(const p of family.people) rows.push(ids.get(p.id)+' [label='+quote(p.name)+(p.id===family.focus?',fillcolor="#dbeafe",penwidth=2':'')+'];');
  for(const l of family.links) {
    const from=ids.get(l.from),to=ids.get(l.to);
    if(l.kind==='parent') rows.push(from+' -> '+to+' [label="亲子"];');
    else rows.push('{rank=same; '+from+'; '+to+';} '+from+' -> '+to+' [dir=none,style=dashed,constraint=false,label="配偶"];');
  }
  return rows.join('\n')+'\n}';
}
export function buildFamilyPackage(family:Family, relations:Relation[], png:Buffer, manifest:unknown):PluginPackage {
  if(png.length<8||png.length>1_300_000||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw Error('invalid or oversized graph image');
  const status={self:'本人',resolved:'已推导',uncertain:'待确认',disconnected:'无路径 / 超出深度'};
  const rows=relations.map(r=>'<tr><td>'+esc(r.person.name)+'</td><td>'+esc(r.person.localTitle??'—')+'</td><td>'+esc(r.titles.join('、')||'—')+'</td><td>'+esc(r.path.join(' / ')||'—')+'</td><td>'+status[r.status]+'</td></tr>').join('');
  const focus=family.people.find(p=>p.id===family.focus)!;
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>亲属关系图谱</title><style>body{margin:0;padding:20px;background:#f5f7fa;color:#1e293b;font:14px/1.6 system-ui,sans-serif}main{max-width:1200px;margin:auto}h1{font-size:23px;margin:0}h2{font-size:16px;margin:0 0 12px}p{margin:8px 0;color:#526477}nav{display:flex;gap:20px;border-bottom:1px solid #d6dee8;margin:18px 0}nav span{padding:8px 0}section{background:white;border:1px solid #dce3eb;border-radius:8px;padding:16px;margin:12px 0}.scroll{overflow:auto}img{display:block;max-width:none;margin:auto}table{border-collapse:collapse;width:100%;min-width:600px;text-align:left}th,td{padding:9px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top}th{background:#f1f5f9}small{color:#64748b}</style></head><body><main><h1>亲属关系图谱</h1><p>以 '+esc(focus.name)+' 为中心 · '+family.people.length+' 位成员 · '+family.links.length+' 条明确关系</p><p>本地生成的只读家谱快照，实线为亲子关系，虚线为配偶关系。泸州称谓由本人或家族确认后录入，标准称谓由计算库提供候选。</p><section><h2>家谱连线</h2><div class="scroll"><img alt="家谱关系图：详细关系见下方表格" src="data:image/png;base64,'+png.toString('base64')+'"></div></section><section><h2>称谓与关系推导</h2><p>家族称谓为用户确认字段；多候选、未知性别、超出深度或无路径保留待确认状态。</p><div class="scroll"><table><thead><tr><th>成员</th><th>家族 / 泸州称谓</th><th>标准称谓候选</th><th>关系路径</th><th>状态</th></tr></thead><tbody>'+rows+'</tbody></table></div></section><small>私有数据：此安装包含成员姓名与关系，禁止上传至公开仓库。</small></main></body></html>';
  const bytes=Buffer.from(html);
  return parsePackage({format:1,manifest,files:[{path:'dist/index.html',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),content:bytes.toString('base64')}]});
}
