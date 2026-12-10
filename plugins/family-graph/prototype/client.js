'use strict';
const $=id=>document.getElementById(id),token=document.querySelector('meta[name=family-token]').content,ns='http://www.w3.org/2000/svg';
let revision='',members=[],graph=null,zoom=1,selected=null,pending=null,busy=false;
function status(text){$('status').textContent=text;}
async function api(data){const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Family-Token':token},body:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Error(j.error||'请求失败');return j;}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){status(e.message);}finally{busy=false;}}
function options(id,values,initial){const el=$(id),old=el.value;el.replaceChildren(...values.map(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.name;return o;}));el.value=values.some(p=>p.id===old)?old:initial||values[0]?.id||'';}
function node(name,attrs){const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;}
function render(){
 const svg=$('svg');svg.replaceChildren();if(!graph)return;
 svg.setAttribute('viewBox','0 0 '+graph.width+' '+graph.height);svg.setAttribute('width',graph.width*zoom);svg.setAttribute('height',graph.height*zoom);
 const byId=new Map(graph.nodes.map(n=>[n.id,n])),lines=new Map();
 for(const e of graph.edges){const a=byId.get(e.from),b=byId.get(e.to);const l=node('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'edge '+e.kind+(e.highlighted?' highlight':'')});lines.set(e.id,l);svg.append(l);}
 for(const n of graph.nodes){
  const g=node('g',{transform:'translate('+n.x+' '+n.y+')',class:'node '+n.role+(n.selected?' selected':''),tabindex:0,role:'button','aria-label':n.name,'data-id':n.id});
  g.append(node('rect',{x:-n.width/2,y:-n.height/2,width:n.width,height:n.height,rx:6}));
  const t=node('text',{'text-anchor':'middle',y:4});t.textContent=Array.from(n.name).slice(0,10).join('')+(Array.from(n.name).length>10?'…':'');g.append(t);svg.append(g);
  const choose=()=>run(async()=>{selected=n.id;await load();});
  g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});
  let start=null,moved=false;
  g.addEventListener('pointerdown',e=>{if(e.button!==0)return;start={x:e.clientX,y:e.clientY,nx:n.x,ny:n.y};moved=false;g.setPointerCapture(e.pointerId);});
  g.addEventListener('pointermove',e=>{if(!start)return;const dx=(e.clientX-start.x)/zoom,dy=(e.clientY-start.y)/zoom;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(!moved)return;n.x=Math.max(n.width/2,Math.min(graph.width-n.width/2,start.nx+dx));n.y=Math.max(n.height/2,Math.min(graph.height-n.height/2,start.ny+dy));g.setAttribute('transform','translate('+n.x+' '+n.y+')');for(const edge of graph.edges){if(edge.from===n.id){lines.get(edge.id).setAttribute('x1',n.x);lines.get(edge.id).setAttribute('y1',n.y);}if(edge.to===n.id){lines.get(edge.id).setAttribute('x2',n.x);lines.get(edge.id).setAttribute('y2',n.y);}}});
  g.addEventListener('pointerup',()=>{if(!start)return;start=null;if(!moved)choose();});
  g.addEventListener('pointercancel',()=>{start=null;});
 }
}
async function load(){
 const opts={query:$('search').value};if($('focus').value)opts.focus=$('focus').value;if($('depth').value)opts.depth=Number($('depth').value);if(selected)opts.selected=selected;
 const r=await api({op:'view',options:opts});revision=r.revision;members=r.members;graph=r.graph;
 for(const id of ['focus','from','to','member'])options(id,members,id==='to'?members[1]?.id:graph.nodes.find(n=>n.role==='focus')?.id);
 $('route').textContent=r.route.status==='connected'?r.route.nodes.map(id=>members.find(p=>p.id===id)?.name).join(' → '):r.route.status==='disconnected'?'无明确关系路径':'显示 '+graph.nodes.length+' / '+r.total+' 人';
 render();status('匹配 '+r.matched+' 位成员');
}
function fillMember(){const p=members.find(x=>x.id===$('member').value);$('name').value=p?.name||'';pending=null;$('apply').disabled=true;$('preview-result').textContent='';}
for(const b of document.querySelectorAll('nav button'))b.addEventListener('click',()=>{for(const x of document.querySelectorAll('nav button')){const active=x===b;x.setAttribute('aria-pressed',String(active));$(x.dataset.panel).hidden=!active;}if(b.dataset.panel==='edit')fillMember();});
$('find').onclick=()=>run(load);$('focus').onchange=()=>run(async()=>{selected=null;await load();});$('search').onkeydown=e=>{if(e.key==='Enter')run(load);};
$('plus').onclick=()=>{zoom=Math.min(2,zoom+.2);render();};$('minus').onclick=()=>{zoom=Math.max(.4,zoom-.2);render();};$('reset').onclick=()=>run(async()=>{zoom=1;selected=null;$('search').value='';$('depth').value='';await load();});
$('query').onclick=()=>run(async()=>{const r=await api({op:'pair',from:$('from').value,to:$('to').value});const out=$('pair-result');out.replaceChildren();for(const [label,item,dialect] of [['A → B',r.forward,r.forwardDialect],['B → A',r.reverse,r.reverseDialect]]){const p=document.createElement('p');p.className='result';p.textContent=label+'：'+(item.person.localTitle||item.titles.join('、')||'待确认')+'；地域候选：'+(dialect.map(x=>x.term).join('、')||'—')+'；路径：'+(item.path.join(' / ')||'—');out.append(p);}status('双向查询完成');});
$('member').onchange=fillMember;$('name').oninput=()=>{pending=null;$('apply').disabled=true;};
$('preview').onclick=()=>run(async()=>{const p=members.find(x=>x.id===$('member').value);const patch=[{op:'update-person',person:{...p,name:$('name').value}}];const result=await api({op:'preview',revision,patch});pending={revision,patch};$('apply').disabled=!result.changed;$('preview-result').textContent=result.changed?'校验通过：确认后修改当前内存示例。':'资料无变化';});
$('apply').onclick=()=>run(async()=>{if(!pending)return;await api({op:'apply',...pending});pending=null;$('apply').disabled=true;await load();fillMember();status('已修改内存示例');});
run(async()=>{await load();fillMember();});
