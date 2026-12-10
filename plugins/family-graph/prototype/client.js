'use strict';
const $=id=>document.getElementById(id),token=document.querySelector('meta[name=family-token]').content,ns='http://www.w3.org/2000/svg';
let revision='',members=[],records={focus:'',links:[],titles:[]},graph=null,zoom=1,selected=null,pending=null,busy=false,editEpoch=0;
function status(text){$('status').textContent=text;}
async function api(data){const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Family-Token':token},body:JSON.stringify(data)});const j=await r.json();if(!r.ok){const e=Error(j.error||'请求失败');e.conflict=r.status===409;throw e;}return j;}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){if(e.conflict){invalidate();$('preview-result').textContent='版本冲突：请刷新并重新预检。';}status(e.message);}finally{busy=false;}}
function options(id,values,initial){const el=$(id),old=el.value;el.replaceChildren(...values.map(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.name;return o;}));el.value=values.some(p=>p.id===old)?old:values.some(p=>p.id===initial)?initial:values[0]?.id||'';}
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
 const r=await api({op:'view',options:opts});if(revision!==r.revision)invalidate();revision=r.revision;members=r.members;records=r.records;graph=r.graph;$('undo').disabled=!r.history.undo;$('redo').disabled=!r.history.redo;$('history-count').textContent='撤销 '+r.history.undo+' · 重做 '+r.history.redo;
 for(const id of ['focus','from','to','member','target'])options(id,members,id==='to'?members[1]?.id:graph.nodes.find(n=>n.role==='focus')?.id);
 $('route').textContent=r.route.status==='connected'?r.route.nodes.map(id=>members.find(p=>p.id===id)?.name).join(' → '):r.route.status==='disconnected'?'无明确关系路径':'显示 '+graph.nodes.length+' / '+r.total+' 人';
 render();status('匹配 '+r.matched+' 位成员');
}
function invalidate(){editEpoch++;pending=null;$('apply').disabled=true;$('preview-result').textContent='';}
const fieldKeys=['member','id','name','sex','year','target','kind','title'];
const fields={'update-person':['member','name','sex','year'],'add-person':['id','name','sex','year'],'remove-person':['member'],'add-link':['member','target','kind'],'remove-link':['member','target'],'set-title':['member','target','title'],'remove-title':['member','target'],'set-focus':['member']};
function recordList(){
 const id=$('member').value,list=$('edit-records');list.replaceChildren();
 const name=x=>members.find(p=>p.id===x)?.name||x;
 const add=text=>{const li=document.createElement('li');li.textContent=text;list.append(li);};
 for(const l of records.links.filter(l=>l.from===id||l.to===id))add(name(l.from)+' → '+name(l.to)+' · '+(l.kind==='spouse'?'配偶':{biological:'生亲',adoptive:'养亲',step:'继亲',unspecified:'亲子（待确认）'}[l.parentType||'unspecified']));
 for(const t of records.titles.filter(t=>t.from===id||t.to===id))add(name(t.from)+' 称 '+name(t.to)+'：'+t.title);
 if(!list.children.length)add('暂无关联记录');
}
function fillMember(){
 const p=members.find(x=>x.id===$('member').value),op=$('operation').value,adding=op==='add-person';
 $('name').value=adding?'':p?.name||'';$('sex').value=adding?'unknown':p?.sex||'unknown';$('year').value=adding?'':p?.birthYear??'';
 const title=records.titles.find(t=>t.from===$('member').value&&t.to===$('target').value);$('title').value=title?.title||'';
 for(const k of fieldKeys)$('field-'+k).hidden=!fields[op].includes(k);
 $('edit-hint').textContent=op==='remove-person'?'删除前须移除全部关联；档案中心不可直接删除。':op==='add-link'||op==='remove-link'?'亲子方向为成员（父母）→ 目标（子女）；配偶可双向删除。':op.includes('title')?'称谓方向为成员 → 目标。':'预检成功后才可确认修改。';
 recordList();invalidate();
}
function buildPatch(){
 const op=$('operation').value,id=$('member').value,to=$('target').value;
 if(op==='add-person'||op==='update-person'){
  const person={id:op==='add-person'?$('new-id').value.trim():id,name:$('name').value,sex:$('sex').value};
  if($('year').value!=='')person.birthYear=Number($('year').value);
  return [{op,person}];
 }
 if(op==='remove-person'||op==='set-focus')return [{op,id}];
 if(op==='add-link'){const type=$('kind').value;return [{op,link:type==='spouse'?{from:id,to,kind:'spouse'}:{from:id,to,kind:'parent',parentType:type}}];}
 if(op==='set-title')return [{op,from:id,to,title:$('title').value}];
 return [{op,from:id,to}];
}
async function refreshEditor(){selected=null;$('focus').value='';await load();fillMember();}

for(const b of document.querySelectorAll('nav button'))b.addEventListener('click',()=>{for(const x of document.querySelectorAll('nav button')){const active=x===b;x.setAttribute('aria-pressed',String(active));$(x.dataset.panel).hidden=!active;}if(b.dataset.panel==='edit')fillMember();});
$('find').onclick=()=>run(load);$('focus').onchange=()=>run(async()=>{selected=null;await load();});$('search').onkeydown=e=>{if(e.key==='Enter')run(load);};
$('plus').onclick=()=>{zoom=Math.min(2,zoom+.2);render();};$('minus').onclick=()=>{zoom=Math.max(.4,zoom-.2);render();};$('reset').onclick=()=>run(async()=>{zoom=1;selected=null;$('search').value='';$('depth').value='';await load();});
$('query').onclick=()=>run(async()=>{const r=await api({op:'pair',from:$('from').value,to:$('to').value});const out=$('pair-result');out.replaceChildren();for(const [label,item,dialect] of [['A → B',r.forward,r.forwardDialect],['B → A',r.reverse,r.reverseDialect]]){const p=document.createElement('p');p.className='result';p.textContent=label+'：'+(item.person.localTitle||item.titles.join('、')||'待确认')+'；地域候选：'+(dialect.map(x=>x.term).join('、')||'—')+'；路径：'+(item.path.join(' / ')||'—');out.append(p);}status('双向查询完成');});
$('operation').onchange=fillMember;$('member').onchange=fillMember;$('target').onchange=()=>{const t=records.titles.find(t=>t.from===$('member').value&&t.to===$('target').value);$('title').value=t?.title||'';invalidate();};
for(const id of ['name','new-id','sex','year','kind','title'])$(id).oninput=invalidate;
$('refresh').onclick=()=>run(async()=>{await refreshEditor();status('已刷新数据');});
for(const action of ['undo','redo'])$(action).onclick=()=>run(async()=>{await api({op:action,revision});await refreshEditor();status(action==='undo'?'已撤销':'已重做');});
$('preview').onclick=()=>run(async()=>{invalidate();const epoch=editEpoch,expected=revision,patch=buildPatch();const result=await api({op:'preview',revision:expected,patch});if(epoch!==editEpoch)return;pending=result.changed?{revision:expected,patch}:null;$('apply').disabled=!result.changed;const c=result.counts;$('preview-result').textContent=result.changed?'校验通过：成员 '+c.peopleBefore+' → '+c.peopleAfter+'，关系 '+c.linksBefore+' → '+c.linksAfter+'，称谓 '+c.titlesBefore+' → '+c.titlesAfter+'。':'资料无变化';});
$('apply').onclick=()=>run(async()=>{if(!pending)return;await api({op:'apply',...pending});pending=null;$('apply').disabled=true;await refreshEditor();status('已修改内存示例');});
run(async()=>{await load();fillMember();});
