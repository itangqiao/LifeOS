import { createHash } from 'node:crypto';
import { parsePackage, type PluginPackage } from '../../../packages/plugin-sdk/src/package.ts';
import { type Family, type Relation } from './model.ts';
import { recordedSiblingGroups } from './siblings.ts';
import { DIALECT, SOURCES, dialectCandidates } from './dialect.ts';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const quote=(s:string)=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"';
export function familyDot(family:Family):string {
  const ids=new Map(family.people.map((p,i)=>[p.id,'n'+i]));
  const rows=['digraph family {','graph [rankdir=TB,bgcolor="white",pad="0.25",nodesep="0.35",ranksep="0.5"];','node [shape=box,style="rounded,filled",fontname="Noto Sans CJK SC",fontsize=12,color="#b8c7d8",fillcolor="#eef4fa"];','edge [fontname="Noto Sans CJK SC",fontsize=10,color="#64748b"];'];
  for(const p of family.people) rows.push(ids.get(p.id)+' [label='+quote(p.name)+(p.id===family.focus?',fillcolor="#dbeafe",penwidth=2':'')+'];');
  for(const l of family.links) {
    const from=ids.get(l.from),to=ids.get(l.to);
    if(l.kind==='parent') rows.push(from+' -> '+to+' [label="'+(l.parentType==='biological'?'生亲':l.parentType==='adoptive'?'养亲':l.parentType==='step'?'继亲':'亲子')+'"'+(l.parentType==='adoptive'||l.parentType==='step'?',style=dotted':'')+'];');
    else rows.push('{rank=same; '+from+'; '+to+';} '+from+' -> '+to+' [dir=none,style=dashed,constraint=false,label="配偶"];');
  }
  return rows.join('\n')+'\n}';
}
export function buildFamilyPackage(family:Family, relations:Relation[], png:Buffer, manifest:unknown, reverse:ReadonlyMap<string,Relation>=new Map()):PluginPackage {
  if(png.length<8||png.length>1_300_000||!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) throw Error('invalid or oversized graph image');
  const status={self:'本人',resolved:'已推导',uncertain:'待确认',disconnected:'无路径 / 超出深度'};
  const regional=(r:Relation)=>dialectCandidates(r).map(e=>esc(e.term)+' <small>（'+esc(SOURCES[e.region].region)+(e.usage==='reference'?' · 背称':'')+'）</small>').join('<br>')||'—';
  const dictionary=DIALECT.map(e=>'<tr><td>'+esc(e.path)+'</td><td>'+esc(e.term)+'</td><td>'+esc(SOURCES[e.region].region)+'</td><td>'+ (e.usage==='historical'?'历史记载':e.usage==='reference'?'背称':'一般候选')+'</td><td>'+esc(e.note??'家庭待确认')+'</td></tr>').join('');
  const sources=Object.values(SOURCES).map(s=>'<p><small>'+esc(s.title)+' · '+esc(s.url)+'</small></p>').join('');
  const rows=relations.map(r=>'<tr><td>'+esc(r.person.name)+'</td><td>'+(r.person.birthYear??'—')+'</td><td>'+esc(r.person.localTitle??'—')+'</td><td>'+regional(r)+'</td><td>'+esc(r.titles.join('、')||'—')+'</td><td>'+esc(r.path.join(' / ')||'—')+'</td><td>'+status[r.status]+'</td></tr>').join('');
  const pairRows=relations.filter(r=>r.person.id!==family.focus&&reverse.has(r.person.id)).map(r=>{
    const back=reverse.get(r.person.id)!;
    const describe=(x:Relation)=>esc(x.titles.join('、')||'—')+' · '+status[x.status]+(x.person.localTitle?' · 家庭称谓：'+esc(x.person.localTitle):'')+'<br><small>'+esc(x.path.join(' / ')||'—')+'</small>';
    return '<details><summary>'+esc(r.person.name)+' · 双向称谓</summary><p>当前视角 → 成员：'+describe(r)+'</p><p>成员 → 当前视角：'+describe(back)+'</p></details>';
  }).join('')||'<p>当前快照未包含反向查询结果。</p>';
  const groups=recordedSiblingGroups(family);
  const groupRows=groups.map(g=>'<details><summary>'+esc(g.parent.name)+' · '+g.members.length+' 位已记录生亲子女 · '+(g.status==='ordered'?'年份可排序':'排行待确认')+'</summary><table><thead><tr><th>成员</th><th>出生年份</th><th>已记录组内顺序</th></tr></thead><tbody>'+g.members.map(m=>'<tr><td>'+esc(m.person.name)+'</td><td>'+(m.person.birthYear??'—')+'</td><td>'+(m.position===null?'待确认':m.position+' / '+m.count)+'</td></tr>').join('')+'</tbody></table></details>').join('')||'<p>暂无至少两位明确记录生亲关系的同组成员。</p>';
  const links=family.links.map(l=>'<tr><td>'+esc(family.people.find(p=>p.id===l.from)!.name)+'</td><td>'+esc(family.people.find(p=>p.id===l.to)!.name)+'</td><td>'+(l.kind==='spouse'?'配偶':l.parentType==='biological'?'生亲':l.parentType==='adoptive'?'养亲':l.parentType==='step'?'继亲':'亲子（类型未确认）')+'</td></tr>').join('');
  const focus=family.people.find(p=>p.id===family.focus)!;
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>亲属关系图谱</title><style>body{margin:0;padding:20px;background:#f5f7fa;color:#1e293b;font:14px/1.6 system-ui,sans-serif}main{max-width:1200px;margin:auto}h1{font-size:23px;margin:0}h2{font-size:16px;margin:0 0 12px}p{margin:8px 0;color:#526477}nav{display:flex;gap:20px;border-bottom:1px solid #d6dee8;margin:18px 0}nav span{padding:8px 0}section{background:white;border:1px solid #dce3eb;border-radius:8px;padding:16px;margin:12px 0}.scroll{overflow:auto;max-width:100%}details{margin:8px 0;padding:8px;border-bottom:1px solid #e2e8f0}summary{cursor:pointer}small{overflow-wrap:anywhere}section{min-width:0}img{display:block;max-width:none;margin:auto}table{border-collapse:collapse;width:100%;min-width:600px;text-align:left}th,td{padding:9px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top}th{background:#f1f5f9}small{color:#64748b}</style></head><body><main><h1>亲属关系图谱</h1><p>以 '+esc(focus.name)+' 为中心 · '+family.people.length+' 位成员 · '+family.links.length+' 条明确关系</p><p>本地生成的只读家谱快照，实线为生亲或类型未确认的亲子关系，点线为养亲/继亲，虚线为配偶关系。地域称谓为公开资料候选，家族确认字段优先展示；标准称谓由计算库提供候选。</p><section><h2>家谱连线</h2><div class="scroll"><img alt="家谱关系图：详细关系见下方表格" src="data:image/png;base64,'+png.toString('base64')+'"></div></section><section><h2>称谓与关系推导</h2><p>家族称谓为用户确认字段；多候选、未知性别、超出深度或无路径保留待确认状态。</p><div class="scroll"><table><thead><tr><th>成员</th><th>出生年份</th><th>家族确认称谓</th><th>地域候选（待确认）</th><th>标准称谓候选</th><th>关系路径</th><th>状态</th></tr></thead><tbody>'+rows+'</tbody></table></div></section><section><h2>双向称谓查询</h2><p>展开成员查看与当前中心人物之间的双向称谓；其他视角可在本机生成新快照。</p>'+pairRows+'</section><section><h2>明确关系记录</h2><div class="scroll"><table><thead><tr><th>起点</th><th>终点</th><th>关系类型</th></tr></thead><tbody>'+links+'</tbody></table></div></section><section><h2>已记录子女排行</h2><p>按明确生亲关系分组，仅在全部已记录成员出生年份明确且互异时排序；未知成员及家庭习惯排行需另行确认。</p><div class="scroll">'+groupRows+'</div></section><section><h2>泸州 / 合江方言词典</h2><p>地方资料候选与民国历史记载分开展示；历史词条不参与现代自动推荐。地域与家庭用法可能不同。背称与当面称呼分开；未命中或有歧义时留空。</p><div class="scroll"><table><thead><tr><th>关系路径</th><th>称谓</th><th>地域</th><th>使用语境</th><th>备注</th></tr></thead><tbody>'+dictionary+'</tbody></table></div>'+sources+'</section><small>私有数据：此安装包含成员姓名与关系，禁止上传至公开仓库。</small></main></body></html>';
  const bytes=Buffer.from(html);
  return parsePackage({format:1,manifest,files:[{path:'dist/index.html',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),content:bytes.toString('base64')}]});
}
