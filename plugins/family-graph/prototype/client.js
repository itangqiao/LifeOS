'use strict';
const $=id=>document.getElementById(id),token=document.querySelector('meta[name=family-token]').content,ns='http://www.w3.org/2000/svg';
let revision='',members=[],records={focus:'',links:[],titles:[]},graph=null,zoom=1,selected=null,pending=null,busy=false,editEpoch=0;
let storage={local:false,dirty:false,savedFile:null},directorySelected=null;
function status(text){$('status').textContent=text;}
function showStorage(next){storage=next;$('storage-controls').hidden=!storage.local;$('save').disabled=!storage.local||!storage.dirty;$('storage-status').textContent=storage.dirty?'有未保存的修改':storage.savedFile?'已保存：'+storage.savedFile:'已打开档案';}
async function api(data){const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','X-Family-Token':token},body:JSON.stringify(data)});const j=await r.json();if(!r.ok){const e=Error(j.error||'请求失败');e.conflict=r.status===409;throw e;}return j;}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){if(e.conflict){invalidate();$('preview-result').textContent='版本冲突：请刷新并重新预检。';}status(e.message);}finally{busy=false;}}
function options(id,values,initial){const el=$(id),old=el.value;el.replaceChildren(...values.map(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.name;return o;}));el.value=values.some(p=>p.id===old)?old:values.some(p=>p.id===initial)?initial:values[0]?.id||'';}
function node(name,attrs){const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));return e;}
function render(){
 const svg=$('svg');svg.replaceChildren();if(!graph)return;
 svg.setAttribute('viewBox','0 0 '+graph.width+' '+graph.height);svg.setAttribute('width',graph.width*zoom);svg.setAttribute('height',graph.height*zoom);
 const byId=new Map(graph.nodes.map(n=>[n.id,n])),lines=new Map(),incident=new Map(graph.nodes.map(n=>[n.id,[]]));
 for(const e of graph.edges){const a=byId.get(e.from),b=byId.get(e.to);const l=node('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'edge '+e.kind+(e.highlighted?' highlight':'')});lines.set(e.id,l);incident.get(e.from).push(e);incident.get(e.to).push(e);svg.append(l);}
 for(const n of graph.nodes){
  const g=node('g',{transform:'translate('+n.x+' '+n.y+')',class:'node '+n.role+(n.selected?' selected':''),tabindex:0,role:'button','aria-label':n.name,'data-id':n.id});
  g.append(node('rect',{x:-n.width/2,y:-n.height/2,width:n.width,height:n.height,rx:6}));
  const t=node('text',{'text-anchor':'middle',y:4});t.textContent=Array.from(n.name).slice(0,10).join('')+(Array.from(n.name).length>10?'…':'');g.append(t);svg.append(g);
  const choose=()=>run(async()=>{selected=n.id;await load();});
  g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});
  let start=null,moved=false;
  g.addEventListener('pointerdown',e=>{if(e.button!==0)return;start={x:e.clientX,y:e.clientY,nx:n.x,ny:n.y};moved=false;g.setPointerCapture(e.pointerId);});
  g.addEventListener('pointermove',e=>{if(!start)return;const dx=(e.clientX-start.x)/zoom,dy=(e.clientY-start.y)/zoom;if(Math.abs(dx)+Math.abs(dy)>4)moved=true;if(!moved)return;n.x=Math.max(n.width/2,Math.min(graph.width-n.width/2,start.nx+dx));n.y=Math.max(n.height/2,Math.min(graph.height-n.height/2,start.ny+dy));g.setAttribute('transform','translate('+n.x+' '+n.y+')');for(const edge of incident.get(n.id)){if(edge.from===n.id){lines.get(edge.id).setAttribute('x1',n.x);lines.get(edge.id).setAttribute('y1',n.y);}if(edge.to===n.id){lines.get(edge.id).setAttribute('x2',n.x);lines.get(edge.id).setAttribute('y2',n.y);}}});
  g.addEventListener('pointerup',()=>{if(!start)return;start=null;if(!moved)choose();});
  g.addEventListener('pointercancel',()=>{start=null;});
 }
}
async function load(){
 const opts={query:$('search').value};if($('focus').value)opts.focus=$('focus').value;if($('depth').value)opts.depth=Number($('depth').value);if(selected)opts.selected=selected;
 const r=await api({op:'view',options:opts});if(revision!==r.revision){invalidate();clearPairResults();}revision=r.revision;showStorage(r.storage);members=r.members;records=r.records;graph=r.graph;$('undo').disabled=!r.history.undo;$('redo').disabled=!r.history.redo;$('history-count').textContent='撤销 '+r.history.undo+' · 重做 '+r.history.redo;
 for(const id of ['focus','from','to','member','target','pedigree-focus'])options(id,members,id==='to'?members[1]?.id:graph.nodes.find(n=>n.role==='focus')?.id);
 $('route').textContent=r.route.status==='connected'?r.route.nodes.map(id=>members.find(p=>p.id===id)?.name).join(' → '):r.route.status==='disconnected'?'无明确关系路径':'显示 '+graph.nodes.length+' / '+r.total+' 人';
 render();renderQuality(r.quality);renderDirectory();const chosen=members.find(p=>p.id===selected);$('node-actions').hidden=!chosen;$('selected-name').textContent=chosen?.name||'';status('匹配 '+r.matched+' 位成员');
 $('pedigree-focus').value=$('focus').value;if(!$('pedigree').hidden)await loadPedigree();
}
function renderQuality(q){
 $('quality-summary').textContent='需核对 '+q.counts.review+' 项 · 资料待补充 '+q.counts.incomplete+' 项';
 const list=$('quality-issues');list.replaceChildren();
 const label=id=>members.find(p=>p.id===id)?.name||id;
 for(const issue of q.issues){const li=document.createElement('li');li.textContent=(issue.severity==='review'?'需核对：':'待补充：')+issue.message+'（'+issue.members.map(label).join('、')+'）';list.append(li);}
 if(!q.issues.length){const li=document.createElement('li');li.textContent='暂无检查提示';list.append(li);}
 const ranks=$('ranks');ranks.replaceChildren();
 for(const group of q.ranks){const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=group.parent.name+' · '+group.members.length+' 位已记录子女';details.append(summary);
 const ul=document.createElement('ul');for(const m of group.members){const li=document.createElement('li');li.textContent=m.person.name+' · '+(m.person.birthYear??'年份未知')+' · '+(m.position===null?'顺序待确认':'组内 '+m.position+' / '+m.count);ul.append(li);}details.append(ul);ranks.append(details);}
}
async function loadDictionary(){
 const data={op:'dictionary',query:$('dialect-search').value,scope:$('dialect-scope').value};
 if($('dialect-region').value)data.region=$('dialect-region').value;
 const rows=await api(data),out=$('dialect-results');out.replaceChildren();$('dialect-count').textContent='共 '+rows.length+' 条';
 if(!rows.length&&data.region==='yongchuan'&&data.scope==='modern'){const p=document.createElement('p');p.textContent='永川现代用法待核实，可切换到历史记载查阅。';out.append(p);}
 for(const r of rows){const article=document.createElement('article');article.className='result';const head=document.createElement('strong');head.textContent=r.term+' · '+r.path;const p=document.createElement('p');p.textContent=r.source.region+' · '+({general:'一般候选',reference:'资料候选',historical:'历史记载'}[r.usage])+(r.note?' · '+r.note:'');const source=document.createElement('small');source.textContent=r.source.title+' · '+r.source.url;article.append(head,p,source);out.append(article);}
}
$('dialect-find').onclick=()=>run(loadDictionary);
$('dialect-region').onchange=()=>{if($('dialect-region').value==='yongchuan'&&$('dialect-scope').value==='modern')$('dialect-scope').value='historical';run(loadDictionary);};
$('dialect-search').onkeydown=e=>{if(e.key==='Enter')run(loadDictionary);};
async function loadComparison(){
 const left=$('compare-left'),right=$('compare-right'),out=$('compare-results');
 out.replaceChildren();$('compare-count').textContent='';
 if(left.value===right.value){$('compare-count').textContent='请选择两个不同地区';return;}
 const rows=await api({op:'dictionary-compare',query:$('compare-search').value,left:left.value,right:right.value,scope:$('compare-scope').value});
 const table=document.createElement('table');table.className='compare-table';
 const head=table.createTHead().insertRow();
 for(const name of ['亲属关系',left.selectedOptions[0].textContent,right.selectedOptions[0].textContent]){const th=document.createElement('th');th.scope='col';th.textContent=name;head.append(th);}
 const body=table.createTBody();
 for(const row of rows){
  const tr=body.insertRow(),path=document.createElement('th');path.scope='row';path.textContent=row.path;tr.append(path);
  for(const entries of [row.left,row.right]){
   const cell=tr.insertCell();
   if(!entries.length){cell.textContent='暂无资料';continue;}
   for(const e of entries){const line=document.createElement('div'),term=document.createElement('strong'),note=document.createElement('small');
    term.textContent=e.term;note.textContent=({general:'地方候选',reference:'资料候选',historical:'历史记载'}[e.usage])+' · '+e.source.region+(e.note?' · '+e.note:'');
    line.append(term,note);cell.append(line);
   }
  }
 }
 out.append(table);$('compare-count').textContent='共 '+rows.length+' 组亲属关系';
 const sources=new Map();for(const row of rows)for(const e of [...row.left,...row.right])sources.set(e.source.url,e.source);
 for(const src of sources.values()){const p=document.createElement('p');p.className='compare-source';p.textContent=src.title+' · '+src.url;out.append(p);}
}
function setDictionaryMode(compare){
 $('dialect-single').hidden=compare;$('dialect-compare').hidden=!compare;
 $('dialect-single-mode').setAttribute('aria-pressed',String(!compare));$('dialect-compare-mode').setAttribute('aria-pressed',String(compare));
 return compare?loadComparison():loadDictionary();
}
$('dialect-single-mode').onclick=()=>run(()=>setDictionaryMode(false));
$('dialect-compare-mode').onclick=()=>run(()=>setDictionaryMode(true));
$('compare-find').onclick=()=>run(loadComparison);
$('compare-search').onkeydown=e=>{if(e.key==='Enter')run(loadComparison);};
for(const id of ['compare-left','compare-right','compare-scope'])$(id).onchange=()=>run(loadComparison);

let pedigreeRows=[],pedigreeSelected=null;
const pedigreeSides=[['pat','父系','爸爸那边'],['core','本家','直系及同辈'],['mat','母系','妈妈那边'],['inlaw','姻亲','配偶及亲家'],['unknown','待归类','关系待确认']];
const genNames={'4':'高祖辈','3':'曾祖辈','2':'祖辈','1':'父辈','0':'同辈','-1':'子辈','-2':'孙辈','-3':'曾孙辈','-4':'玄孙辈'};
function pedigreeSelection(){return {focus:$('pedigree-focus').value,left:$('pedigree-left').value,right:$('pedigree-right').value,scope:$('pedigree-scope').value};}
function pedigreeDetail(){
 const r=pedigreeRows.find(p=>p.id===pedigreeSelected);$('pedigree-detail').hidden=!r;if(!r)return;
 $('pedigree-person').textContent=r.name;$('pedigree-path').textContent=(r.path.join(' / ')|| (r.status==='self'?'本人':'暂无已确认路径'))+(r.status==='uncertain'?' · 称谓待核实':'');
 $('pedigree-pair').disabled=r.id===$('pedigree-focus').value;$('pedigree-link').disabled=members.length<2;
 for(const b of $('pedigree-chart').querySelectorAll('button[data-person]'))b.setAttribute('aria-pressed',String(b.dataset.person===r.id));
}
function renderPedigree(){
 const out=$('pedigree-chart');out.replaceChildren();
 const table=document.createElement('table');table.className='pedigree-table';
 const head=table.createTHead().insertRow();
 const th=document.createElement('th');th.textContent='辈分';th.scope='col';head.append(th);
 for(const [key,title,sub] of pedigreeSides){const h=document.createElement('th'),small=document.createElement('small');h.className='side-'+key;h.scope='col';h.textContent=title;small.textContent=sub;h.append(small);head.append(h);}
 const body=table.createTBody(),gens=[...new Set(pedigreeRows.map(r=>r.generation))].sort((a,b)=>a===null?1:b===null?-1:b-a);
 const makeCard=r=>{
  const b=document.createElement('button');b.type='button';b.className='pedigree-card';b.dataset.person=r.id;b.setAttribute('aria-pressed',String(r.id===pedigreeSelected));
  const add=(tag,value,cls)=>{const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;b.append(el);};
  add('strong',r.titles.join(' / ')||'称谓待确认');add('span',r.name);if(r.confirmed)add('small','家庭：'+r.confirmed);if(r.status==='uncertain')add('small','称谓待核实','pedigree-uncertain');
  if(r.status!=='self')for(const [key,id] of [['left','pedigree-left'],['right','pedigree-right']]){
   const label=$(id).selectedOptions[0].textContent,entries=r.comparison[key]||[];
   add('small',label+'：'+(entries.map(e=>e.term+'（'+(e.usage==='historical'?'历史':e.usage==='reference'?'资料候选':'地方候选')+'）').join(' / ')||'暂无资料'));
  }
  b.onclick=()=>{pedigreeSelected=r.id;pedigreeDetail();};return b;
 };
 for(const g of gens){
  const tr=body.insertRow(),label=document.createElement('th');label.scope='row';label.textContent=g===null?'辈分待确认':genNames[String(g)]||((g>0?'上':'下')+Math.abs(g)+'代');tr.append(label);
  for(const [side] of pedigreeSides){
   const td=tr.insertCell();td.className='side-'+side;
   const rows=pedigreeRows.filter(r=>r.generation===g&&r.side===side).sort((a,b)=>(a.birthYear??99999)-(b.birthYear??99999)||a.id.localeCompare(b.id));
   const used=new Set();
   for(const r of rows){if(used.has(r.id))continue;used.add(r.id);
    // Only explicitly recorded, unambiguous one-to-one spouses within a cell.
    const partners=records.links.filter(l=>l.kind==='spouse'&&(l.from===r.id||l.to===r.id));
    const other=partners.length===1?(partners[0].from===r.id?partners[0].to:partners[0].from):null;
    const partner=rows.find(p=>p.id===other&&!used.has(p.id));
    const pair=partner&&records.links.filter(l=>l.kind==='spouse'&&(l.from===partner.id||l.to===partner.id)).length===1;
    if(pair){const group=document.createElement('div'),tie=document.createElement('span');group.className='pedigree-couple';tie.className='pedigree-tie';tie.setAttribute('aria-label','已记录配偶');group.append(makeCard(r),tie,makeCard(partner));td.append(group);used.add(partner.id);}else td.append(makeCard(r));
   }
  }
 }
 out.append(table);pedigreeDetail();
}
async function loadPedigree(){
 const s=pedigreeSelection();if(!s.focus)return;
 $('pedigree-chart').replaceChildren();$('pedigree-detail').hidden=true;pedigreeRows=[];
 if(s.left===s.right){$('pedigree-status').textContent='请选择两个不同地区';return;}
 $('pedigree-status').textContent='正在计算辈分与称谓';
 const controls=['pedigree-focus','pedigree-left','pedigree-right','pedigree-scope','pedigree-home'];
 for(const id of controls)$(id).disabled=true;
 try{
  const r=await api({op:'pedigree',...s});
  if(r.revision!==revision){$('pedigree-status').textContent='档案已变化，请刷新后重试';return;}
  pedigreeRows=r.rows;if(!pedigreeRows.some(p=>p.id===pedigreeSelected))pedigreeSelected=null;
  $('pedigree-status').textContent=r.rows.length+' 位成员 · '+new Set(r.rows.filter(p=>p.generation!==null).map(p=>p.generation)).size+' 个已记录辈分';
  renderPedigree();
 }catch(e){$('pedigree-status').textContent=e.message;throw e;}finally{for(const id of controls)$(id).disabled=false;}
}
async function pedigreeCenter(id){if(!id)return;$('focus').value=id;$('search').value='';$('depth').value='';selected=null;pedigreeSelected=null;await load();}
$('pedigree-focus').onchange=()=>run(()=>pedigreeCenter($('pedigree-focus').value));
$('pedigree-home').onclick=()=>run(()=>pedigreeCenter(records.focus));
for(const id of ['pedigree-left','pedigree-right','pedigree-scope'])$(id).onchange=()=>run(loadPedigree);
$('pedigree-center').onclick=()=>run(()=>pedigreeCenter(pedigreeSelected));
$('pedigree-add').onclick=()=>directoryEdit('add-person');
$('pedigree-edit').onclick=()=>{directorySelected=pedigreeSelected;directoryEdit('update-person');};
$('pedigree-relative').onclick=()=>{if(!pedigreeSelected)return;directorySelected=pedigreeSelected;directoryEdit('add-relative');$('new-id').value=crypto.randomUUID();invalidate();};
$('pedigree-link').onclick=()=>{directorySelected=pedigreeSelected;directoryEdit('add-link');};
$('pedigree-pair').onclick=()=>{if(!pedigreeSelected)return;const s=pedigreeSelection();openPanel('pair');$('from').value=s.focus;$('to').value=pedigreeSelected;$('pair-left').value=s.left;$('pair-right').value=s.right;$('pair-scope').value=s.scope;clearPairResults();$('query').click();};
$('pedigree-graph').onclick=()=>run(async()=>{selected=pedigreeSelected;$('search').value='';$('depth').value='';openPanel('graph');await load();});

function renderDirectory(){
 const query=$('directory-search').value.trim().toLocaleLowerCase(),list=$('directory-list');
 const visible=members.filter(p=>p.name.toLocaleLowerCase().includes(query)||p.id.toLocaleLowerCase().includes(query)).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id));
 if(!visible.some(p=>p.id===directorySelected))directorySelected=visible.find(p=>p.id===records.focus)?.id||visible[0]?.id||null;
 const focused=list.contains(document.activeElement)?document.activeElement.dataset.member:null;
 list.replaceChildren();$('directory-count').textContent=visible.length+' / '+members.length+' 位成员';
 for(const p of visible){
  const b=document.createElement('button'),name=document.createElement('strong'),meta=document.createElement('small');
  b.type='button';b.className='member-row';b.dataset.member=p.id;b.setAttribute('aria-pressed',String(p.id===directorySelected));
  name.textContent=p.name;meta.textContent=(p.id===records.focus?'档案中心 · ':'')+(p.birthYear??'年份未知')+' · '+p.id;
  b.append(name,meta);b.onclick=()=>{directorySelected=p.id;renderDirectory();};list.append(b);if(focused===p.id)b.focus();
 }
 const person=members.find(p=>p.id===directorySelected),relations=$('directory-relations'),titles=$('directory-titles');
 $('directory-name').textContent=person?.name||'暂无匹配成员';$('directory-meta').textContent=person?({male:'男',female:'女',unknown:'性别未知'}[person.sex]||'性别未知')+' · '+(person.birthYear??'出生年份未知')+' · '+person.id:'';
 $('directory-actions').hidden=!person;$('directory-pair').disabled=members.length<2; $('directory-link').disabled=members.length<2;
 relations.replaceChildren();titles.replaceChildren();
 const label=id=>members.find(p=>p.id===id)?.name||id;
 const add=(parent,description,id)=>{const li=document.createElement('li');li.textContent=description;if(id){const b=document.createElement('button');b.type='button';b.textContent=label(id);b.onclick=()=>{$('directory-search').value='';directorySelected=id;renderDirectory();};li.append(' ',b);}parent.append(li);};
 if(person){
  for(const l of records.links.filter(l=>l.from===person.id||l.to===person.id)){
   const other=l.from===person.id?l.to:l.from;
   const type=l.kind==='spouse'?'配偶':({biological:'生亲',adoptive:'养亲',step:'继亲',unspecified:'亲子（待确认）'}[l.parentType||'unspecified'])+(l.from===person.id?' · 子女':' · 父母');
   add(relations,type,other);
  }
  for(const t of records.titles.filter(t=>t.from===person.id||t.to===person.id))add(titles,label(t.from)+' 称 '+label(t.to)+'：'+t.title,t.from===person.id?t.to:t.from);
 }
 if(!relations.children.length)add(relations,'暂无已记录关系');
 if(!titles.children.length)add(titles,'暂无家庭确认称谓');
}
$('directory-search').oninput=renderDirectory;
function directoryEdit(op){const id=directorySelected;openPanel('edit');$('operation').value=op;if(id)$('member').value=id;if(op==='add-link')$('target').value=members.find(p=>p.id!==id)?.id||'';if(op==='add-relative'){$('relative-direction').value='parent';$('kind').value='unspecified';}fillMember();}
$('directory-add').onclick=()=>directoryEdit('add-person');
$('directory-edit').onclick=()=>directoryEdit('update-person');
$('directory-link').onclick=()=>directoryEdit('add-link');
$('directory-graph').onclick=()=>run(async()=>{if(!directorySelected)return;selected=directorySelected;$('search').value='';$('depth').value='';openPanel('graph');await load();});
$('directory-pair').onclick=()=>{if(!directorySelected||members.length<2)return;openPanel('pair');$('from').value=directorySelected;$('to').value=members.find(p=>p.id===records.focus&&p.id!==directorySelected)?.id||members.find(p=>p.id!==directorySelected)?.id||'';clearPairResults();$('query').click();};

function openPanel(id){const b=document.querySelector('nav button[data-panel="'+id+'"]');if(b)b.click();}
function invalidate(){editEpoch++;pending=null;$('apply').disabled=true;$('preview-result').textContent='';}
const fieldKeys=['member','id','name','sex','year','target','direction','kind','title'];
const fields={'update-person':['member','name','sex','year'],'add-person':['id','name','sex','year'],'add-relative':['member','id','name','sex','year','direction','kind'],'remove-person':['member'],'add-link':['member','target','kind'],'remove-link':['member','target'],'set-title':['member','target','title'],'remove-title':['member','target'],'set-focus':['member']};
function recordList(){
 const id=$('member').value,list=$('edit-records');list.replaceChildren();
 const name=x=>members.find(p=>p.id===x)?.name||x;
 const add=text=>{const li=document.createElement('li');li.textContent=text;list.append(li);};
 for(const l of records.links.filter(l=>l.from===id||l.to===id))add(name(l.from)+' → '+name(l.to)+' · '+(l.kind==='spouse'?'配偶':{biological:'生亲',adoptive:'养亲',step:'继亲',unspecified:'亲子（待确认）'}[l.parentType||'unspecified']));
 for(const t of records.titles.filter(t=>t.from===id||t.to===id))add(name(t.from)+' 称 '+name(t.to)+'：'+t.title);
 if(!list.children.length)add('暂无关联记录');
}
function fillMember(){
 const p=members.find(x=>x.id===$('member').value),op=$('operation').value,adding=op==='add-person'||op==='add-relative';
 $('name').value=adding?'':p?.name||'';$('sex').value=adding?'unknown':p?.sex||'unknown';$('year').value=adding?'':p?.birthYear??'';
 const title=records.titles.find(t=>t.from===$('member').value&&t.to===$('target').value);$('title').value=title?.title||'';
 for(const k of fieldKeys)$('field-'+k).hidden=!fields[op].includes(k);syncRelativeKind();
 $('edit-hint').textContent=op==='add-relative'?'一次预检同时新增成员及明确关系；亲子类型须确认，其他亲属关系通过已记录关系推算。':op==='remove-person'?'删除前须移除全部关联；档案中心不可直接删除。':op==='add-link'||op==='remove-link'?'亲子方向为成员（父母）→ 目标（子女）；配偶可双向删除。':op.includes('title')?'称谓方向为成员 → 目标。':'预检成功后才可确认修改。';
 recordList();invalidate();
}
function syncRelativeKind(){
 const relative=$('operation').value==='add-relative';
 const spouseOption=$('kind').querySelector('option[value=spouse]');
 spouseOption.disabled=relative;
 if(relative&&$('kind').value==='spouse')$('kind').value='unspecified';
 if(relative)$('field-kind').hidden=$('relative-direction').value==='spouse';
}
function buildPatch(){
 const op=$('operation').value,id=$('member').value,to=$('target').value;
 if(op==='add-person'||op==='update-person'||op==='add-relative'){
  const person={id:op==='update-person'?id:$('new-id').value.trim(),name:$('name').value,sex:$('sex').value};
  if($('year').value!=='')person.birthYear=Number($('year').value);
  if(op==='add-relative'){const direction=$('relative-direction').value,kind=$('kind').value;const link=direction==='spouse'?{from:id,to:person.id,kind:'spouse'}:{from:direction==='parent'?person.id:id,to:direction==='parent'?id:person.id,kind:'parent',parentType:kind};return [{op:'add-person',person},{op:'add-link',link}];}
  return [{op,person}];
 }
 if(op==='remove-person'||op==='set-focus')return [{op,id}];
 if(op==='add-link'){const type=$('kind').value;return [{op,link:type==='spouse'?{from:id,to,kind:'spouse'}:{from:id,to,kind:'parent',parentType:type}}];}
 if(op==='set-title')return [{op,from:id,to,title:$('title').value}];
 return [{op,from:id,to}];
}
async function refreshEditor(){selected=null;$('focus').value='';await load();fillMember();}

for(const b of document.querySelectorAll('nav button'))b.addEventListener('click',()=>{for(const x of document.querySelectorAll('nav button')){const active=x===b;x.setAttribute('aria-pressed',String(active));$(x.dataset.panel).hidden=!active;}if(b.dataset.panel==='edit')fillMember();if(b.dataset.panel==='members')renderDirectory();if(b.dataset.panel==='pedigree')run(loadPedigree);if(b.dataset.panel==='dictionary')run($('dialect-compare').hidden?loadDictionary:loadComparison);});
$('node-focus').onclick=()=>run(async()=>{if(!selected)return;$('focus').value=selected;selected=null;$('search').value='';await load();});
$('node-pair').onclick=()=>{if(!selected)return;openPanel('pair');$('from').value=$('focus').value;$('to').value=selected;$('query').click();};
$('node-edit').onclick=()=>{if(!selected)return;openPanel('edit');$('operation').value='update-person';$('member').value=selected;fillMember();};
$('find').onclick=()=>run(load);$('focus').onchange=()=>run(async()=>{selected=null;await load();});$('search').onkeydown=e=>{if(e.key==='Enter')run(load);};
$('plus').onclick=()=>{zoom=Math.min(2,zoom+.2);render();};$('minus').onclick=()=>{zoom=Math.max(.4,zoom-.2);render();};$('reset').onclick=()=>run(async()=>{zoom=1;selected=null;$('search').value='';$('depth').value='';await load();});
function renderPairComparison(result,leftLabel,rightLabel){
 const out=$('pair-comparison');out.replaceChildren();
 const table=document.createElement('table');table.className='compare-table';
 const head=table.createTHead().insertRow();
 for(const name of ['称谓方向',leftLabel,rightLabel]){const th=document.createElement('th');th.scope='col';th.textContent=name;head.append(th);}
 const body=table.createTBody(),sources=new Map();
 for(const [label,relation] of [['A → B',result.forward],['B → A',result.reverse]]){
  const tr=body.insertRow(),th=document.createElement('th');th.scope='row';th.textContent=label;tr.append(th);
  for(const side of ['left','right']){
   const td=tr.insertCell();
   if(relation.status!=='resolved'){td.textContent='关系待确认';continue;}
   if(!relation[side].length){td.textContent='暂无资料';continue;}
   for(const entry of relation[side]){
    const line=document.createElement('div'),term=document.createElement('strong'),note=document.createElement('small');
    term.textContent=entry.term;note.textContent=({general:'地方候选',reference:'资料候选',historical:'历史记载'}[entry.usage])+' · '+entry.source.region+(entry.note?' · '+entry.note:'');
    line.append(term,note);td.append(line);sources.set(entry.source.url,entry.source);
   }
  }
 }
 out.append(table);
 for(const src of sources.values()){const p=document.createElement('p');p.className='compare-source';p.textContent=src.title+' · '+src.url;out.append(p);}
}
function clearPairResults(){$('pair-result').replaceChildren();$('pair-comparison').replaceChildren();}
function pairSelection(){return {from:$('from').value,to:$('to').value,left:$('pair-left').value,right:$('pair-right').value,scope:$('pair-scope').value};}
async function querySelectedPair(){
 const selected=pairSelection(),out=$('pair-result');
 clearPairResults();
 if(selected.left===selected.right){status('请选择两个不同地区');return;}
 const r=await api({op:'pair',from:selected.from,to:selected.to,regions:{left:selected.left,right:selected.right,scope:selected.scope}});
 if(JSON.stringify(selected)!==JSON.stringify(pairSelection()))return;
 for(const [label,item] of [['A → B',r.forward],['B → A',r.reverse]]){
  const p=document.createElement('p');p.className='result';
  p.textContent=label+'：'+(item.person.localTitle?'家族确认 '+item.person.localTitle+'；':'')+'标准称谓 '+(item.titles.join('、')||'待确认')+'；路径：'+(item.path.join(' / ')||'—');out.append(p);
 }
 const evidence=document.createElement('p');evidence.textContent='生亲同辈证据：'+({full:'同父母',half:'仅一位共同生亲（双方均记录两位）',shared:'共同生亲记录，完整性待确认',unconfirmed:'暂无共同生亲证据'}[r.sibling?.kind]||'本人');out.append(evidence);
 renderPairComparison(r.comparison,$('pair-left').selectedOptions[0].textContent,$('pair-right').selectedOptions[0].textContent);status('双向查询完成');
}
$('query').onclick=()=>run(querySelectedPair);
for(const id of ['from','to','pair-left','pair-right','pair-scope'])$(id).onchange=()=>{clearPairResults();status('选择已更新，请点击双向查询');};
$('relative-direction').onchange=()=>{syncRelativeKind();invalidate();};$('operation').onchange=fillMember;$('member').onchange=fillMember;$('target').onchange=()=>{const t=records.titles.find(t=>t.from===$('member').value&&t.to===$('target').value);$('title').value=t?.title||'';invalidate();};
for(const id of ['name','new-id','sex','year','kind','title'])$(id).oninput=invalidate;
$('refresh').onclick=()=>run(async()=>{await refreshEditor();status('已刷新数据');});
for(const action of ['undo','redo'])$(action).onclick=()=>run(async()=>{await api({op:action,revision});await refreshEditor();status(action==='undo'?'已撤销':'已重做');});
$('preview').onclick=()=>run(async()=>{invalidate();const epoch=editEpoch,expected=revision,patch=buildPatch();const result=await api({op:'preview',revision:expected,patch});if(epoch!==editEpoch)return;pending=result.changed?{revision:expected,patch}:null;$('apply').disabled=!result.changed;const c=result.counts;$('preview-result').textContent=result.changed?'校验通过：成员 '+c.peopleBefore+' → '+c.peopleAfter+'，关系 '+c.linksBefore+' → '+c.linksAfter+'，称谓 '+c.titlesBefore+' → '+c.titlesAfter+'。预检后需核对 '+result.quality.review+' 项，待补充 '+result.quality.incomplete+' 项。':'资料无变化';});
$('apply').onclick=()=>run(async()=>{if(!pending)return;const addingRelative=$('operation').value==='add-relative',added=addingRelative?pending.patch[0].person.id:null,previousFocus=$('focus').value;await api({op:'apply',...pending});pending=null;$('apply').disabled=true;await refreshEditor();if(added){if(members.some(p=>p.id===previousFocus))$('focus').value=previousFocus;pedigreeSelected=added;$('pedigree-focus').value=$('focus').value;openPanel('pedigree');await loadPedigree();}status(storage.local?'已修改，尚未保存':'已修改内存示例');});
$('save').onclick=()=>run(async()=>{const r=await api({op:'save',revision});showStorage(r);await load();status(r.dirty?'已保存一个版本，当前仍有未保存修改':'已保存新版本');});
run(async()=>{await load();fillMember();});
