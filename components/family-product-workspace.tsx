'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Table2,GitFork,Users,Plus,Settings2,Search} from 'lucide-react';
import {parseFamily,queryPair,memoizeCalculator,type Family,type Person,type Sex,type Link,type ParentType} from '@/plugins/family-graph/src/model';
import {projectPedigree} from '@/plugins/family-graph/src/pedigree';
import {projectGraph} from '@/plugins/family-graph/src/projection';
import {compareRelationDialect,SOURCES,type Region} from '@/plugins/family-graph/src/dialect';
import relationship from '@/plugins/family-graph/vendor/relationship.min.mjs';
import styles from './family-product-workspace.module.css';
import FamilyKinshipCalculator from './family-kinship-calculator';
import FamilyThreeGraph from './family-three-graph';
import {Box as CubeIcon} from 'lucide-react';
import {X} from 'lucide-react';
import {recordedParents,siblingPatch} from '@/plugins/family-graph/src/relative-entry';

type Snapshot={installationRevision:string;version:string|null;family:Family|null};
type Scope='all'|'modern'|'historical';
type RegionView='standard'|'compare'|Region;
type Patch=Array<Record<string,unknown>>;
type Counts={peopleBefore:number;peopleAfter:number;linksBefore:number;linksAfter:number;titlesBefore:number;titlesAfter:number};
type Plan={kind:'edit';version:string;patch:Patch;digest:string;counts:Counts}|{kind:'restore';version:string|null;installationRevision:string;digest:string;backup:string;passphrase:string;counts:{people:number;links:number;titles:number}};
type Draft={mode:'relative'|'edit'|'person'|'link'|'unlink'|'title'|'untitle'|'remove'|'family-name'|'generation-word';anchor:string;name:string;sex:Sex;year:string;note:string;direction:'parent'|'child'|'spouse'|'sibling';parentType:ParentType;target:string;title:string;generation:string;parents:string[];rank:'older'|'younger'|null};
type Row=ReturnType<typeof projectPedigree>[number];
const sides=[['pat','父系'],['core','本家'],['mat','母系'],['inlaw','姻亲'],['unknown','待归类']] as const;
const regions:Record<Region,string>={luzhou:'四川泸州',hejiang:'四川合江','hejiang-history':'合江历史',yongchuan:'重庆永川'};
const regionTabs:readonly {id:RegionView;name:string}[]=[{id:'standard',name:'标准称谓'},{id:'luzhou',name:'四川泸州'},{id:'yongchuan',name:'重庆永川'},{id:'hejiang',name:'四川合江'},{id:'hejiang-history',name:'合江历史'},{id:'compare',name:'地区对照'}];
const sideInfo=['爸爸那边','自家人','妈妈那边','配偶与亲家那边','关系待核实'];
const names:Record<string,string>={'4':'高祖辈','3':'曾祖辈','2':'祖辈','1':'父辈','0':'同辈','-1':'子辈','-2':'孙辈','-3':'曾孙辈','-4':'玄孙辈'};
const genName=(g:number|null)=>g===null?'辈分待确认':names[String(g)]??((g>0?'上':'下')+Math.abs(g)+'代');
const label=(r:Row)=>r.titles.join(' / ')||'称谓待确认';
const digestOk=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
class RequestFailure extends Error{constructor(readonly code:number){super('家谱请求失败');}}
async function request(body?:unknown){
 const response=await fetch('/api/family-archive',{cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 if(!response.ok)throw new RequestFailure(response.status);
 return response.json();
}
function snapshot(raw:unknown):Snapshot{
 const s=raw as Snapshot;
 if(!s||typeof s.installationRevision!=='string'||(s.version!==null&&typeof s.version!=='string')||(s.family===null)!==(s.version===null))throw Error('invalid snapshot');
 return {...s,family:s.family===null?null:parseFamily(s.family)};
}
function dialectText(entries:ReturnType<typeof compareRelationDialect>['left']){
 return entries.length?entries.map(e=>e.term+'（'+({general:'地方候选',reference:'资料候选',historical:'历史记载'}[e.usage])+'）').join(' / '):'暂无资料';
}
function patchFor(d:Draft,family:Family,personId?:string):Patch{
 if(d.mode==='family-name')return [{op:'set-family-title',title:d.title.trim()}];
 if(d.mode==='generation-word')return [{op:'set-generation-word',generation:Number(d.generation),word:d.title.trim()}];
 const person:Person={id:d.mode==='edit'?d.anchor:personId??crypto.randomUUID(),name:d.name.trim(),sex:d.sex,...(d.year?{birthYear:Number(d.year)}:{}),...(d.note.trim()?{note:d.note.trim()}:{})};
 const link=(from:string,to:string):Link=>d.direction==='spouse'?{from,to,kind:'spouse'}:{from:d.direction==='parent'?to:from,to:d.direction==='parent'?from:to,kind:'parent',parentType:d.parentType};
 if(d.mode==='relative'&&d.direction==='sibling')return siblingPatch(family,d.anchor,person,d.parents,d.parentType);
 if(d.mode==='relative')return [{op:'add-person',person},{op:'add-link',link:link(d.anchor,person.id)}];
 if(d.mode==='person'||d.mode==='edit')return [{op:d.mode==='edit'?'update-person':'add-person',person}];
 if(d.mode==='link')return [{op:'add-link',link:link(d.anchor,d.target)}];
 if(d.mode==='unlink')return [{op:'remove-link',from:d.anchor,to:d.target}];
 if(d.mode==='title')return [{op:'set-title',from:d.anchor,to:d.target,title:d.title.trim()}];
 if(d.mode==='untitle')return [{op:'remove-title',from:d.anchor,to:d.target}];
 return [{op:'remove-person',id:d.anchor}];
}
function matrixGroups(rows:Row[],family:Family){
 const gens=[...new Set(rows.map(r=>r.generation))].sort((a,b)=>a===b?0:a===null?1:b===null?-1:b-a);
 return gens.map(g=>({g,cells:sides.map(([side])=>{
  const members=rows.filter(r=>r.generation===g&&r.side===side).sort((a,b)=>(a.birthYear??99999)-(b.birthYear??99999)||a.id.localeCompare(b.id));
  const used=new Set<string>(),groups:Row[][]=[];
  for(const row of members){if(used.has(row.id))continue;used.add(row.id);
   const partners=family.links.filter(l=>l.kind==='spouse'&&(l.from===row.id||l.to===row.id));
   const other=partners.length===1?(partners[0].from===row.id?partners[0].to:partners[0].from):null;
   const partner=members.find(p=>p.id===other&&!used.has(p.id));
   if(partner&&family.links.filter(l=>l.kind==='spouse'&&(l.from===partner.id||l.to===partner.id)).length===1){used.add(partner.id);groups.push([row,partner]);}else groups.push([row]);
  }
  return groups;
 })}));
}
function Connections({family,focus,selected,rows,query,onSelect}:{family:Family;focus:string;selected:string;rows:Row[];query:string;onSelect:(id:string)=>void}){
 const [zoom,setZoom]=useState(1);
 const graph=useMemo(()=>projectGraph(family,{focus,selected:selected||undefined,query}),[family,focus,selected,query]);
 const groups=matrixGroups(rows.filter(r=>graph.nodes.some(n=>n.id===r.id)),family);
 const pts=new Map<string,{x:number;y:number}>();let y=60;
 for(const group of groups){let max=1;group.cells.forEach((cell,i)=>{let k=0;for(const rs of cell)for(const row of rs){pts.set(row.id,{x:100+i*180,y:y+k*60});k++;}max=Math.max(max,k);});y+=max*60+25;}
 const height=Math.max(140,y);
 return <section aria-label="关系连线"><div className={styles.controls}><button className="btn" onClick={()=>setZoom(z=>Math.min(1.8,z+.2))}>放大</button><button className="btn" onClick={()=>setZoom(z=>Math.max(.6,z-.2))}>缩小</button><button className="btn" onClick={()=>setZoom(1)}>重置缩放</button><span className="muted">{graph.nodes.length} 人 · {graph.edges.length} 条已记录关系</span></div><div className={styles.scroll}><svg role="group" aria-label="家族关系连线图" viewBox={'0 0 920 '+height} width={920*zoom} height={height*zoom}>
 {graph.edges.map(e=>{const a=pts.get(e.from),b=pts.get(e.to);return a&&b?<line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.highlighted?'var(--primary)':'var(--muted)'} strokeWidth={e.highlighted?3:1.5} strokeDasharray={e.kind==='spouse'?'5 3':undefined}/>:null;})}
 {graph.nodes.map(n=>{const p=pts.get(n.id);return p?<g key={n.id} role="button" tabIndex={0} aria-label={n.name} onClick={()=>onSelect(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(n.id);}}}><rect x={p.x-70} y={p.y-20} width={140} height={40} rx={6} fill={n.selected||n.role==='focus'?'var(--accent-soft)':'var(--surface-raised)'} stroke={n.selected||n.role==='focus'?'var(--primary)':'var(--line)'}/><title>{n.name}{n.note?' · '+n.note:''}</title><text x={p.x} y={p.y+4} textAnchor="middle" fill="var(--ink)" fontSize={12}>{n.name.length>10?n.name.slice(0,10)+'…':n.name}</text></g>:null;})}
 </svg></div><p className="muted">虚线：配偶；实线：已记录亲子。高亮为一条已记录关系路径。</p></section>;
}

export default function FamilyProductWorkspace(){
 const [data,setData]=useState<Snapshot|null>(null),[busy,setBusy]=useState(true),[notice,setNotice]=useState(''),[error,setError]=useState('');
 const [focus,setFocus]=useState(''),[selected,setSelected]=useState(''),[left,setLeft]=useState<Region>('luzhou'),[right,setRight]=useState<Region>('yongchuan'),[scope,setScope]=useState<Scope>('all'),[query,setQuery]=useState(''),[view,setView]=useState<'pedigree'|'graph'|'three'|'members'>('pedigree');
 const [regionView,setRegionView]=useState<RegionView>('standard'),[settingsOpen,setSettingsOpen]=useState(false),[drawerOpen,setDrawerOpen]=useState(false);
 const detailRef=useRef<HTMLElement|null>(null),lastCard=useRef<HTMLElement|null>(null);
 const editorRef=useRef<HTMLElement|null>(null),backupRef=useRef<HTMLElement|null>(null);
 const dialogRef=useRef<HTMLDialogElement|null>(null);
 const [draft,setDraft]=useState<Draft|null>(null),[plan,setPlan]=useState<Plan|null>(null),[secret,setSecret]=useState(''),[backup,setBackup]=useState(''),[pairOpen,setPairOpen]=useState(false);
 useEffect(()=>{if(draft?.mode){const dialog=dialogRef.current;if(dialog&&!dialog.open)dialog.showModal();}},[draft?.mode]);
 useEffect(()=>{if(settingsOpen)backupRef.current?.scrollIntoView({block:'nearest'});},[settingsOpen]);
 useEffect(()=>{if(drawerOpen)detailRef.current?.focus({preventScroll:true});},[drawerOpen]);
 useEffect(()=>{if(!drawerOpen)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape'){setDrawerOpen(false);lastCard.current?.focus({preventScroll:true});}};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[drawerOpen]);
 const active=useRef(false),locked=useRef(false),epoch=useRef(0);
 function clear(){setDraft(null);setPlan(null);setSecret('');setBackup('');}
 function adopt(s:Snapshot){setData(s);setFocus(old=>s.family?.people.some(p=>p.id===old)?old:s.family?.focus??'');setSelected(old=>s.family?.people.some(p=>p.id===old)?old:s.family?.focus??'');}
 async function reload(){const s=snapshot(await request());if(active.current)adopt(s);return s;}
 useEffect(()=>{active.current=true;const e=++epoch.current;setBusy(true);
  request().then(raw=>{if(active.current&&epoch.current===e){adopt(snapshot(raw));setError('');}}).catch(()=>{if(active.current&&epoch.current===e){setData(null);setError('家谱档案暂不可读取，请重新读取。');}}).finally(()=>{if(active.current&&epoch.current===e)setBusy(false);});
  return()=>{active.current=false;epoch.current++;};
 },[]);
 async function act(fn:()=>Promise<void>){
  if(locked.current||busy)return;locked.current=true;setBusy(true);setError('');setNotice('');
  try{await fn();}catch(e){
   if(!active.current)return;
   const code=e instanceof RequestFailure?e.code:0;
   setPlan(null);setSecret('');setBackup('');
   if(code===400){setError('输入、编辑或加密备份校验失败，请检查后重新预检。');}
   else{clear();setData(null);setSelected('');setFocus('');setError(code===403?'插件已停用或档案不可用。':code===409?'档案版本冲突或写入结果未确认，已停止保存；请重新核对档案。':'档案操作未确认，请重新读取核对；不会自动重试。');
    if(code!==403){try{await reload();}catch{/* require explicit retry */}}
   }
  }finally{locked.current=false;if(active.current)setBusy(false);}
 }
 const family=data?.family??null,center=family?.people.some(p=>p.id===focus)?focus:family?.focus??'';
 const rows=useMemo(()=>family?projectPedigree(family,center,memoizeCalculator(relationship),left,left===right?(left==='luzhou'?'yongchuan':'luzhou'):right,regionView==='compare'?scope:'all'):[],[family,center,left,right,scope,regionView]);
 const chosen=family?.people.find(p=>p.id===selected),row=rows.find(r=>r.id===selected);
 const rootGeneration=rows.find(r=>r.id===family?.focus)?.generation??0;
 const generationKey=(g:number)=>String(g-rootGeneration);
 const pair=useMemo(()=>family&&pairOpen&&selected&&center&&selected!==center&&left!==right&&family.people.some(p=>p.id===selected)?queryPair(family,center,selected,memoizeCalculator(relationship)):null,[family,pairOpen,center,selected,left,right]);
 const visible=rows.filter(r=>!query.trim()||[r.name,r.id,...r.titles,r.confirmed??'',family?.people.find(p=>p.id===r.id)?.note??''].some(x=>x.normalize('NFKC').toLowerCase().includes(query.normalize('NFKC').trim().toLowerCase())));
 const groups=family?matrixGroups(visible.filter(r=>r.side!=='unknown'&&r.generation!==null),family):[];
 const unknown=visible.filter(r=>r.side==='unknown'||r.generation===null);
 const generationCount=new Set(rows.filter(r=>r.generation!==null).map(r=>r.generation)).size;
 const sideCounts=sides.map(([side])=>visible.filter(r=>r.side===side&&r.id!==center).length);
 function selectRegion(id:RegionView){setRegionView(id);setPairOpen(false);if(id!=='standard'&&id!=='compare'){setLeft(id);if(right===id)setRight(id==='luzhou'?'yongchuan':'luzhou');}}
 function choose(id:string){setSelected(id);setPairOpen(false);setDrawerOpen(false);clear();}
 function inspect(id:string,source?:HTMLElement){choose(id);lastCard.current=source??null;setDrawerOpen(true);setPairOpen(id!==center);}
 function closeDrawer(){setDrawerOpen(false);lastCard.current?.focus({preventScroll:true});}
 function openDraft(mode:Draft['mode'],anchor=selected,target?:string,generation?:number){
  const p=family?.people.find(p=>p.id===anchor);setDrawerOpen(false);setPlan(null);setSecret('');setBackup('');
  setDraft({mode,anchor,name:mode==='edit'?p?.name??'':'',sex:mode==='edit'?p?.sex??'unknown':'unknown',year:mode==='edit'&&p?.birthYear?String(p.birthYear):'',note:mode==='edit'?p?.note??'':'',direction:'child',parentType:'unspecified',target:target??family?.people.find(p=>p.id!==anchor)?.id??'',title:mode==='family-name'?family?.title??'家族辈分谱':mode==='generation-word'&&generation!==undefined?family?.generationWords?.[String(generation)]??'':'',generation:String(generation??0),parents:[],rank:null});
 }
 const relativeHint=useMemo(()=>{if(!family||!draft||draft.mode!=='relative')return null;try{let id='preview-member';while(family.people.some(p=>p.id===id))id+='x';const patch=patchFor({...draft,name:draft.name.trim()||'待填写姓名'},family,id);const person=patch[0].person as Person,links=patch.slice(1).map(p=>p.link as Link);const candidate=parseFamily({...family,people:[...family.people,person],links:[...family.links,...links]});const relation=queryPair(candidate,center,id,memoizeCalculator(relationship));return {forward:relation.forward.titles,reverse:relation.reverse.titles};}catch{return null;}},[family,draft,center]);
 const sharedParents=family&&draft?.direction==='sibling'?recordedParents(family,draft.anchor):[];
 const anchorYear=family?.people.find(p=>p.id===draft?.anchor)?.birthYear;
 const rankConflict=!!(draft?.direction==='sibling'&&draft.rank&&anchorYear&&draft.year&&(draft.rank==='older'?Number(draft.year)>anchorYear:Number(draft.year)<anchorYear));
 const siblingBlocked=!!(draft?.direction==='sibling'&&(!draft.parents.length||rankConflict));
 function update(p:Partial<Draft>){setPlan(null);setDraft(d=>d?{...d,...p}:null);}
 async function preview(){
  if(!data?.version||!draft||!family||siblingBlocked)return;const version=data.version;
  await act(async()=>{const patch=patchFor(draft,family);setPlan(null);const result=await request({action:'preview',version,patch});if(!active.current)return;if(result.expectedVersion!==version||!digestOk(result.candidateDigest)||!result.counts)throw Error('invalid preview');if(!result.changed){setNotice('资料无变化。');return;}setPlan({kind:'edit',version,patch,digest:result.candidateDigest,counts:result.counts});});
 }
 async function commit(){
  if(!plan||!data||plan.version!==data.version)return;const p=plan;
  await act(async()=>{setPlan(null);
   if(p.kind==='edit'){const result=await request({action:'commit',version:p.version,patch:p.patch,candidateDigest:p.digest,confirm:p.digest});if(!['written','unchanged'].includes(result.status)||typeof result.version!=='string')throw Error('unknown commit');const s=await reload();if(s.version!==result.version)throw Error('version changed after commit');if(active.current){const person=p.patch.find(x=>x.op==='add-person')?.person as Person|undefined;if(person&&s.family?.people.some(x=>x.id===person.id))setSelected(person.id);clear();setView('pedigree');setQuery('');setNotice('已保存，档案已重新读取。');}}
   else{const s=snapshot(await request({action:'restore',version:p.version,installationRevision:p.installationRevision,backup:p.backup,passphrase:p.passphrase,candidateDigest:p.digest,confirm:p.digest}));const confirmed=await reload();if(confirmed.version!==s.version)throw Error('restore outcome changed');if(active.current){clear();setNotice('加密档案已恢复并重新读取。');}}
  });
 }
 async function create(){if(!data||data.version!==null)return;await act(async()=>{await request({action:'initialize',installationRevision:data.installationRevision,confirm:'family.graph'});await reload();if(active.current)setNotice('已新建本人档案。');});}
 async function exportBackup(){
  if(!data?.version||!secret)return;const version=data.version,passphrase=secret;
  await act(async()=>{const r=await request({action:'backup',version,passphrase,confirm:version});if(!active.current)return;if(typeof r.backup!=='string'||r.backup.length>540*1024)throw Error('invalid backup');const raw=Uint8Array.from(atob(r.backup),s=>s.charCodeAt(0));const url=URL.createObjectURL(new Blob([raw],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download='family-encrypted-backup.json';a.click();URL.revokeObjectURL(url);setSecret('');setNotice('加密备份已生成，请妥善保管文件和口令。');});
 }
 async function selectBackup(file:File|null){setPlan(null);setBackup('');setError('');if(!file)return;if(file.size>400*1024){setError('备份文件过大。');return;}await act(async()=>{const bytes=new Uint8Array(await file.arrayBuffer());let b='';for(const x of bytes)b+=String.fromCharCode(x);if(active.current)setBackup(btoa(b));});}
 async function restorePreview(){
  if(!data||!backup||!secret)return;const p={version:data.version,installationRevision:data.installationRevision,backup,passphrase:secret};
  await act(async()=>{setPlan(null);const result=await request({action:'restore-preview',...p});if(!active.current)return;if(!digestOk(result.candidateDigest)||!result.counts)throw Error('invalid restore preview');setPlan({kind:'restore',...p,digest:result.candidateDigest,counts:result.counts});setSecret('');setBackup('');});
 }
 const secretValid=new TextEncoder().encode(secret).length>=16&&new TextEncoder().encode(secret).length<=1024;
 const personMode=draft&&['edit','person','relative'].includes(draft.mode),relationMode=draft&&['relative','link'].includes(draft.mode),targetMode=draft&&['link','unlink','title','untitle'].includes(draft.mode);
 const renderCard=(r:Row)=>{
  const isCenter=r.id===center;const local=regionView!=='standard'&&regionView!=='compare'?r.comparison.left:[];
  const term=isCenter?(r.id===family?.focus?'我':'本人'):local.length?local.map(e=>e.term).join(' / '):label(r);
  const note=family?.people.find(p=>p.id===r.id)?.note;
  return <button key={r.id} type="button" className={styles.card+(isCenter?' '+styles.centerCard:'')} aria-pressed={r.id===selected} data-person={r.id} onClick={e=>inspect(r.id,e.currentTarget)}><strong>{term}</strong><span>{r.name}{isCenter?' · 中心':''}</span>{note&&<small className={styles.personNote}>{note}</small>}{!isCenter&&r.path.length>0&&<small>{r.path.join(' / ')}</small>}{r.confirmed&&<small>家族确认：{r.confirmed}</small>}{r.status==='uncertain'&&<small className={styles.candidate}>称谓待核实</small>}{!isCenter&&regionView==='compare'&&<><small>{regions[left]}：{dialectText(r.comparison.left)}</small><small>{regions[right]}：{dialectText(r.comparison.right)}</small></>}{!isCenter&&regionView!=='standard'&&regionView!=='compare'&&<small className={styles.candidate}>{local.length?dialectText(local):'地方资料待核实 · 标准称谓'}</small>}</button>;
 };
 return <section className={styles.workspace} aria-label="家族辈分谱工作区">
 <nav className={styles.regionBar} aria-label="地区称谓切换"><span>地区</span><div className={styles.regionTabs}>{regionTabs.map(t=><button key={t.id} type="button" aria-pressed={regionView===t.id} onClick={()=>selectRegion(t.id)}>{t.name}</button>)}</div></nav>
 <header className={styles.heading}><div className={styles.mastBrand}><span className={styles.seal} aria-hidden="true">谱</span><div><p className={styles.eyebrow}>以{family?.people.find(p=>p.id===center)?.name??'我'}为中心 · 家族辈分</p><h1>{family?.title??'家族辈分谱'}</h1><div className={styles.mastStats}><span><b>{family?.people.length??0}</b> 位亲人</span><span><b>{generationCount}</b> 代同谱</span><span>点任意一位，看怎么称呼</span></div></div></div><div className={styles.mastActions}>{family&&<label className={styles.perspective}><span>视角</span><select aria-label="当前视角" value={center} onChange={e=>{setFocus(e.target.value);setPairOpen(false);clear();}}>{family.people.map(p=><option key={p.id} value={p.id}>{p.name}{p.id===family.focus?'（本人）':''}</option>)}</select></label>}{family&&<button className="btn primary" disabled={busy||!chosen} onClick={()=>openDraft('relative',center)}><Plus size={16}/>添加亲属</button>}<button className="btn" aria-expanded={settingsOpen} disabled={busy} onClick={()=>setSettingsOpen(v=>!v)}><Settings2 size={16}/>设置与备份</button><button className="btn" disabled={busy} onClick={()=>void act(async()=>{clear();await reload();if(active.current)setNotice('档案已重新读取。');})}>重新读取档案</button></div></header>
 {error&&<p role="alert" className="alert error">{error}</p>}{notice&&<p role="status" className="alert success">{notice}</p>}
 {!data?(busy?<div className="plugin-skeleton" aria-busy="true" aria-label="读取家谱"><div/><div/><div/></div>:<p className="muted">档案暂不可用。</p>):<>
 <fieldset disabled={busy} className={styles.fieldset}>
 {!family?<div className={styles.empty}><h2>从本人开始</h2><p>当前没有私有家谱档案。新建后默认中心人物为小明，可修改姓名；也可从加密备份恢复。</p><button className="btn primary" onClick={()=>void create()}>新建我的家谱</button></div>:<>
 <div className={styles.viewbar}><div className={styles.seg} role="group" aria-label="查看方式">{([{id:'pedigree',title:'辈分表',Icon:Table2},{id:'three',title:'3D 关系图',Icon:CubeIcon},{id:'graph',title:'关系连线',Icon:GitFork},{id:'members',title:'成员目录',Icon:Users}] as const).map(({id,title,Icon})=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}><Icon size={15}/>{title}</button>)}</div><div className={styles.hint}><span>越往上辈分越高</span><span>左边爸爸家，右边妈妈家</span><span>填出生年份有助区分堂哥、堂弟</span></div></div>
 {center!==family.focus&&<div className={styles.viewing}><span>现在站在 {family.people.find(p=>p.id===center)?.name} 的角度</span><button className="btn" onClick={()=>{setFocus(family.focus);choose(family.focus);}}>回到我的视角</button></div>}
 {regionView==='compare'&&<div className={styles.controls}><label>地区 A<select aria-label="地区 A" value={left} onChange={e=>{setLeft(e.target.value as Region);setPairOpen(false);}}>{Object.entries(regions).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label><label>地区 B<select aria-label="地区 B" value={right} onChange={e=>{setRight(e.target.value as Region);setPairOpen(false);}}>{Object.entries(regions).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label><label>资料范围<select aria-label="资料范围" value={scope} onChange={e=>setScope(e.target.value as Scope)}><option value="all">全部资料</option><option value="modern">地方候选</option><option value="historical">历史记载</option></select></label></div>}
 <div className={styles.searchbar}><label><Search size={15}/><input aria-label="搜索成员" placeholder="搜索成员或称谓" value={query} maxLength={120} onChange={e=>setQuery(e.target.value)}/></label><button className="btn" onClick={()=>openDraft('person',center)}>新增独立成员</button></div>
 {regionView==='compare'&&left===right?<p role="alert">请选择两个不同地区。</p>:<><p className={styles.chartMeta}>{family.links.length} 条已记录关系 · {visible.length} 人匹配{regionView!=='standard'&&' · 地方候选与历史称谓需家庭确认'}</p>
 {view==='pedigree'?<><div className={styles.scroll} tabIndex={0} aria-label="家族辈分表"><table className={styles.matrix}><thead><tr><th scope="col" className={styles.corner}>辈分</th>{sides.slice(0,4).map(([k,t],i)=><th scope="col" key={k} data-side={k}><strong>{t}</strong><span>{sideInfo[i]}</span><small>{sideCounts[i]} 人</small></th>)}</tr></thead><tbody>{groups.map(({g,cells})=><tr key={String(g)} data-zero={g===0}><th scope="row" className={styles.generation}><span className={styles.genNum}>{g!==null&&g>0?'+'+g:g??'?'}</span><strong>{genName(g)}</strong>{g!==null&&<button type="button" className={styles.zibei} aria-label={'设置'+genName(g)+'字辈'} onClick={()=>openDraft('generation-word',center,undefined,Number(generationKey(g)))}>{family.generationWords?.[generationKey(g)]?family.generationWords[generationKey(g)]+'字辈':'＋字辈'}</button>}</th>{cells.slice(0,4).map((cell,i)=><td key={sides[i][0]} data-side={sides[i][0]} data-empty={cell.length===0}><div className={styles.cell}><span className={styles.cellTag}>{sides[i][1]} · {sideInfo[i]}</span>{cell.map(group=><div key={group[0].id} className={group.length===2?styles.couple:styles.single}>{renderCard(group[0])}{group.length===2&&<><span className={styles.tie} aria-hidden="true"/>{renderCard(group[1])}</>}</div>)}</div></td>)}</tr>)}</tbody></table>{!visible.length&&<p className={styles.chartMeta}>暂无匹配成员</p>}</div>{unknown.length>0&&<section className={styles.unclassified} aria-label="待归类成员"><h2>待归类 · {unknown.length} 人</h2><p>关系或辈分证据不足，保留成员供核实。</p><div className={styles.members}>{unknown.map(renderCard)}</div></section>}</>:view==='three'?<FamilyThreeGraph family={family} focus={center} selected={selected} rows={rows} visible={visible} term={r=>{const local=regionView!=='standard'&&regionView!=='compare'?r.comparison.left:[];return local.length?local.map(e=>e.term).join(' / '):label(r);}} onSelect={id=>inspect(id)} onFallback={()=>setView('graph')}/>:view==='graph'?<Connections family={family} focus={center} selected={selected} rows={rows} query={query} onSelect={id=>inspect(id)}/>:<div className={styles.members}>{visible.map(renderCard)}{!visible.length&&<p>暂无匹配成员</p>}</div>}
 {chosen&&<section ref={detailRef} tabIndex={drawerOpen?-1:undefined} className={styles.detail+(drawerOpen?' '+styles.memberDrawer:'')} aria-label="成员详情">{drawerOpen&&<button type="button" className={styles.drawerClose} aria-label="关闭成员详情" onClick={closeDrawer}><X size={20}/></button>}<p className={styles.eyebrow}>{row?genName(row.generation)+' · '+(sides.find(([s])=>s===row.side)?.[1]??'待归类'):'成员'}</p><h2>{row?label(row):'称谓待确认'}</h2><p><strong>{chosen.name}</strong>{chosen.birthYear?' · '+chosen.birthYear+' 年生':''}</p>{chosen.note&&<p className={styles.personNote}>备注：{chosen.note}</p>}<p className="muted">{row?.path.join(' / ')||'本人或暂无明确路径'}</p><div className={styles.controls}><button className="btn" onClick={()=>{setFocus(chosen.id);setDrawerOpen(false);setPairOpen(false);clear();}}>切换为此人视角</button><button className="btn" disabled={selected===center} onClick={()=>setPairOpen(v=>!v)}>查看双向称谓</button><button className="btn" onClick={()=>openDraft('edit')}>修改资料</button>{drawerOpen&&<button className="btn primary" onClick={()=>openDraft('relative',chosen.id)}>给 TA 添加亲属</button>}<button className="btn" disabled={family.people.length<2} onClick={()=>openDraft('link')}>关联已有成员</button><button className="btn" disabled={family.people.length<2} onClick={()=>openDraft('title',center,selected!==center?selected:undefined)}>设置家族称谓</button><button className="btn" disabled={chosen.id===family.focus||family.links.some(l=>l.from===chosen.id||l.to===chosen.id)||family.titles?.some(t=>t.from===chosen.id||t.to===chosen.id)} onClick={()=>openDraft('remove')}>删除独立成员</button></div>
 {family.links.filter(l=>l.from===chosen.id||l.to===chosen.id).map(l=><div key={l.from+':'+l.to} className={styles.record}><span>{family.people.find(p=>p.id===l.from)?.name} → {family.people.find(p=>p.id===l.to)?.name} · {l.kind==='spouse'?'配偶':l.parentType==='biological'?'生亲':l.parentType==='adoptive'?'养亲':l.parentType==='step'?'继亲':'亲子待确认'}</span><button className="btn" onClick={()=>openDraft('unlink',l.from,l.to)}>移除关系</button></div>)}
 {(family.titles??[]).filter(t=>t.from===chosen.id||t.to===chosen.id).map(t=><div key={t.from+':'+t.to} className={styles.record}><span>{family.people.find(p=>p.id===t.from)?.name} 称 {family.people.find(p=>p.id===t.to)?.name}：{t.title}</span><button className="btn" onClick={()=>openDraft('untitle',t.from,t.to)}>移除家族称谓</button></div>)}
 {pair&&<div className={styles.pair}>{([['A → B',pair.forward],['B → A',pair.reverse]] as const).map(([direction,rel])=>{const comparison=compareRelationDialect(rel,left,right,scope);return <article key={direction}><strong>{direction} · {rel.person.name}</strong><p>{rel.person.localTitle?'家族确认：'+rel.person.localTitle+'；':''}标准称谓：{rel.titles.join(' / ')||'待确认'}；路径：{rel.path.join(' / ')||'—'}</p><p>{regions[left]}：{dialectText(comparison.left)}</p><p>{regions[right]}：{dialectText(comparison.right)}</p></article>;})}</div>}
 </section>}
 <details><summary>地区资料来源与使用说明</summary><p>历史记载及地方候选须结合家庭习惯确认，歧义保持待核实。</p>{[left,right].map(k=><p key={k}>{SOURCES[k].title} · <a href={SOURCES[k].url} target="_blank" rel="noopener noreferrer">{SOURCES[k].region}</a></p>)}</details></>}
 </>}
 {draft&&family&&<dialog ref={dialogRef} className={styles.editorDialog} aria-label="编辑家谱" onCancel={e=>{e.preventDefault();if(!busy)clear();}}><section ref={editorRef} className={styles.detail} aria-label="家谱编辑"><h2>{({relative:'添加亲属',edit:'修改资料',person:'新增成员',link:'关联已有成员',unlink:'移除关系',title:'设置家族称谓',untitle:'移除家族称谓',remove:'删除独立成员','family-name':'修改家谱名称','generation-word':'设置字辈'}[draft.mode])}</h2><p>关系起点：{family.people.find(p=>p.id===draft.anchor)?.name??'—'}</p>{draft.mode==='relative'&&<div className={styles.quickAdd}><label>TA 是谁的亲属<select aria-label="关系起点" value={draft.anchor} onChange={e=>update({anchor:e.target.value,parents:[]})}>{family.people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div role="group" aria-label="快捷亲属关系">{([{name:'爸爸',direction:'parent',sex:'male'},{name:'妈妈',direction:'parent',sex:'female'},{name:'丈夫',direction:'spouse',sex:'male'},{name:'妻子',direction:'spouse',sex:'female'},{name:'儿子',direction:'child',sex:'male'},{name:'女儿',direction:'child',sex:'female'},{name:'哥哥',direction:'sibling',sex:'male',rank:'older'},{name:'弟弟',direction:'sibling',sex:'male',rank:'younger'},{name:'姐姐',direction:'sibling',sex:'female',rank:'older'},{name:'妹妹',direction:'sibling',sex:'female',rank:'younger'}] as const).map(k=><button key={k.name} type="button" className="btn" aria-pressed={draft.direction===k.direction&&draft.sex===k.sex&&draft.rank===('rank' in k?k.rank:null)} onClick={()=>update({direction:k.direction,sex:k.sex,rank:'rank' in k?k.rank:null,parents:[]})}>{k.name}</button>)}</div>{draft.direction==='sibling'&&<div className={styles.sharedParents}><strong>选择共同父母</strong>{sharedParents.length?sharedParents.map(({person})=><label key={person.id}><input type="checkbox" checked={draft.parents.includes(person.id)} onChange={e=>update({parents:e.target.checked?[...draft.parents,person.id]:draft.parents.filter(id=>id!==person.id)})}/>{person.name}</label>):<><p>请先登记至少一位共同父母，再添加兄弟姐妹。</p><button type="button" className="btn" onClick={()=>update({direction:'parent',sex:'unknown',rank:null,parents:[]})}>先添加父母</button></>}<small>仅建立你选中的亲子关系；长幼按已知出生年份计算。</small>{rankConflict&&<p role="alert">出生年份与所选长幼不一致，请修改年份或亲属类型。</p>}</div>}{relativeHint&&<p className={styles.liveHint} aria-live="polite">添加后，当前视角称 TA：<strong>{relativeHint.forward.join(' / ')||'待确认'}</strong> · TA 称当前视角：{relativeHint.reverse.join(' / ')||'待确认'}</p>}</div>}<div className={styles.controls}>{personMode&&<><label>姓名<input aria-label="姓名" value={draft.name} maxLength={60} onChange={e=>update({name:e.target.value})}/></label><label>性别<select aria-label="性别" value={draft.sex} onChange={e=>update({sex:e.target.value as Sex})}><option value="unknown">待确认</option><option value="male">男</option><option value="female">女</option></select></label><label>出生年份<input aria-label="出生年份" type="number" min="1" max="9999" value={draft.year} onChange={e=>update({year:e.target.value})}/></label><label>成员备注<input aria-label="成员备注" maxLength={120} value={draft.note} onChange={e=>update({note:e.target.value})}/></label></>}
 {targetMode&&<label>目标成员<select aria-label="目标成员" value={draft.target} disabled={draft.mode==='unlink'||draft.mode==='untitle'} onChange={e=>update({target:e.target.value})}>{family.people.filter(p=>p.id!==draft.anchor).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {relationMode&&<><label>亲属关系<select aria-label="亲属关系" value={draft.direction} onChange={e=>update({direction:e.target.value as Draft['direction'],rank:null,parents:[]})}><option value="parent">父母</option><option value="child">子女</option><option value="spouse">配偶</option>{draft.mode==='relative'&&<option value="sibling">兄弟姐妹</option>}</select></label>{draft.direction!=='spouse'&&<label>亲子类型<select aria-label="亲子类型" value={draft.parentType} onChange={e=>update({parentType:e.target.value as ParentType})}><option value="unspecified">待确认</option><option value="biological">生亲</option><option value="adoptive">养亲</option><option value="step">继亲</option></select></label>}</>}
 {draft.mode==='title'&&<label>家族称谓<input aria-label="家族称谓" value={draft.title} maxLength={60} onChange={e=>update({title:e.target.value})}/></label>}{draft.mode==='family-name'&&<label>家谱名称<input aria-label="家谱名称" value={draft.title} maxLength={40} onChange={e=>update({title:e.target.value})}/></label>}{draft.mode==='generation-word'&&<label>这一辈的字<input aria-label="字辈" value={draft.title} maxLength={2} onChange={e=>update({title:e.target.value})}/></label>}</div><div className={styles.controls}><button className="btn primary" disabled={busy||siblingBlocked||!!(personMode&&!draft.name.trim())||!!(targetMode&&!draft.target)||draft.mode==='title'&&!draft.title.trim()} onClick={()=>void preview()}>预检修改</button><button className="btn" disabled={busy} onClick={clear}>取消编辑</button></div>{error&&<p role="alert" className="alert error">{error}</p>}{plan?.kind==='edit'&&<section className={styles.confirm} aria-label="确认家谱操作"><h2>确认修改并保存</h2><p>成员 {plan.counts.peopleBefore} → {plan.counts.peopleAfter}；关系 {plan.counts.linksBefore} → {plan.counts.linksAfter}；称谓 {plan.counts.titlesBefore} → {plan.counts.titlesAfter}</p><div className={styles.controls}><button className="btn primary" disabled={busy} onClick={()=>void commit()}>确认保存</button><button className="btn" onClick={()=>setPlan(null)}>取消确认</button></div></section>}</section></dialog>}
 {settingsOpen&&family&&<section className={styles.detail} aria-label="家谱设置"><h2>家谱设置</h2><p>当前家谱：{family.title??'家族辈分谱'}</p><div className={styles.controls}><button type="button" className="btn" onClick={()=>openDraft('family-name',center)}>修改家谱名称</button></div></section>}
 {(settingsOpen||!family)&&<section ref={backupRef} className={styles.detail} aria-label="加密备份与恢复"><h2>加密备份与恢复</h2><p className="muted">口令至少 16 UTF-8 字节；恢复将替换当前档案，建议先备份。口令和文件仅用于本次本机操作。</p><div className={styles.controls}><label>备份口令<input type="password" autoComplete="new-password" aria-label="备份口令" value={secret} onChange={e=>{setPlan(null);setSecret(e.target.value);}}/></label><button className="btn" disabled={!data.version||!secretValid} onClick={()=>void exportBackup()}>下载加密备份</button><label>恢复文件<input type="file" aria-label="恢复文件" accept=".json,application/json,application/octet-stream" onChange={e=>{const file=e.target.files?.[0]??null;e.target.value='';void selectBackup(file);}}/></label><button className="btn" disabled={!backup||!secretValid} onClick={()=>void restorePreview()}>预检恢复</button>{backup&&<span className="muted">已选择加密文件</span>}</div></section>}
 {plan?.kind==='restore'&&<section className={styles.confirm} aria-label="确认家谱操作"><h2>确认恢复并替换档案</h2><p>恢复 {plan.counts.people} 位成员、{plan.counts.links} 条关系、{plan.counts.titles} 条称谓。此操作将替换现有档案。</p><div className={styles.controls}><button className="btn primary" onClick={()=>void commit()}>确认覆盖恢复</button><button className="btn" onClick={()=>{setPlan(null);setSecret('');setBackup('');}}>取消确认</button></div></section>}
 </fieldset></>}
 <FamilyKinshipCalculator key={family?.focus??'empty'} initialSex={family?.people.find(p=>p.id===family.focus)?.sex} region={regionView==='compare'?left:regionView==='standard'?undefined:regionView} compare={regionView==='compare'&&left!==right?right:undefined}/>
 </section>;
}
