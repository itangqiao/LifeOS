import {useEffect,useRef,useState,type FormEvent,type CSSProperties} from 'react';
import {DndContext,closestCenter,pointerWithin,useDroppable,type CollisionDetection,KeyboardSensor,PointerSensor,useSensor,useSensors,type DragEndEvent} from '@dnd-kit/core';
import {SortableContext,rectSortingStrategy,sortableKeyboardCoordinates,useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {validateWorkspace,revision,type Workspace,type WorkspaceMutation} from '../core/model.ts';
import {tiles,nextPosition,putBoard,putFolder,putBookmark,removeItem,reorderTiles,moveTile,resizeTile,type Tile} from '../core/desktop.ts';
import {compressImage} from './image-upload';
import {exportJson,exportHtml,parseImport,mergeImport} from '../core/transfer.ts';
type Snapshot={revision:number;workspace:Workspace};
type Editor={kind:'board'|'folder'|'bookmark';id:string;title:string;url:string;destination:string;image?:string};
const dropPrefix='folder-drop:';
const detectCollision:CollisionDetection=args=>{
 const hits=pointerWithin(args).filter(hit=>String(hit.id).startsWith(dropPrefix));
 if(hits.length)return hits;
 return closestCenter({...args,droppableContainers:args.droppableContainers.filter(c=>!String(c.id).startsWith(dropPrefix))});
};
function FolderDrop({id,title,disabled=false}:{id:string|null;title:string;disabled?:boolean}){const d=useDroppable({id:dropPrefix+(id??'root'),disabled});return <div ref={d.setNodeRef} className={'folder-drop'+(d.isOver?' drop-over':'')} data-drop-target={id??'root'} aria-label={'拖入 '+title}>拖入{title}</div>;}
const tag=(r:number)=>'"wd-'+r+'"';
// Stable, local fallback colors; no favicon network service or external requests.
function iconTone(seed:string){let h=0;for(const c of seed)h=(Math.imul(31,h)+c.codePointAt(0)!)>>>0;return h%8;}
function IconGlyph({title,icon,seed}:{title:string;icon?:string;seed?:string}){return <span className="glyph" data-tone={iconTone(seed??title)}>{icon?<img src={icon} alt="" loading="lazy"/>:Array.from(title)[0]?.toUpperCase()}</span>;}
function TileCard({tile,childrenTiles,editing,busy,onOpen,onEdit,onOpenChild,onResize}:{tile:Tile;childrenTiles:Tile[];editing:boolean;busy:boolean;onOpen:()=>void;onEdit:()=>void;onOpenChild:(id:string)=>void;onResize:(w:number,h:number)=>void}){
 const s=useSortable({id:tile.value.id,disabled:!editing||busy});
 const title=tile.kind==='folder'?tile.value.name:tile.value.title;
 const width=tile.value.width??(tile.kind==='folder'?2:1),height=tile.value.height??1;
 const resizeStart=useRef<{x:number;y:number;cellW:number;cellH:number}|null>(null);
 return <article ref={s.setNodeRef} data-tile-id={tile.value.id} className={tile.kind==="folder"?"tile folder-tile":"tile"} style={{transform:CSS.Transform.toString(s.transform),transition:s.transition,opacity:s.isDragging?0.55:1,'--tile-w':width,'--tile-h':height} as CSSProperties}>
  {editing&&<button className="drag" type="button" aria-label={'移动 '+title} ref={s.setActivatorNodeRef} {...s.attributes} {...s.listeners} disabled={busy}>⠿</button>}
  {tile.kind==='folder'?<div className="folder-entry">
   <div className="folder-preview" role="group" aria-label={title+' 快捷入口'}>
    {childrenTiles.slice(0,9).map(child=>child.kind==='bookmark'?editing?<IconGlyph key={child.value.id} title={child.value.title} icon={child.value.icon} seed={new URL(child.value.url).hostname}/>:<a className="preview-link" key={child.value.id} href={child.value.url} target="_blank" rel="noopener noreferrer" aria-label={'打开 '+child.value.title} title={child.value.title}><IconGlyph title={child.value.title} icon={child.value.icon} seed={new URL(child.value.url).hostname}/></a>:editing?<span className="mini-folder" key={child.value.id}>▦</span>:<button type="button" className="preview-link" key={child.value.id} aria-label={'打开子文件夹 '+child.value.name} title={child.value.name} onClick={()=>onOpenChild(child.value.id)}><span className="mini-folder">▦</span></button>)}
    {!childrenTiles.length&&<button className="preview-link" type="button" onClick={onOpen} aria-label={'进入空文件夹 '+title}><span className="mini-folder">▦</span></button>}
   </div>
   {editing&&<FolderDrop id={tile.value.id} title={title} disabled={busy}/>}
   <button className="folder-open tile-name" type="button" onClick={onOpen} aria-label={title+' 文件夹'} title={'进入 '+title}>{title}{childrenTiles.length>9&&<span className="folder-count"> +{childrenTiles.length-9}</span>}</button>
  </div>:<a className="tile-link" href={tile.value.url} target="_blank" rel="noopener noreferrer"><IconGlyph title={title} icon={tile.value.icon} seed={new URL(tile.value.url).hostname}/><span className="tile-name">{title}</span><small className="sr-only">{new URL(tile.value.url).hostname}</small></a>}
  {editing&&<><button type="button" className="edit" disabled={busy} onClick={onEdit} aria-label={'编辑 '+title}>编辑</button><button type="button" className="resize-handle" disabled={busy} aria-label={'调整尺寸 '+title} title="拖动调整宽高；方向键调整" onPointerDown={e=>{const grid=e.currentTarget.closest('.grid');if(!grid)return;const c=getComputedStyle(grid);const cellW=parseFloat(c.gridTemplateColumns)+parseFloat(c.columnGap),cellH=parseFloat(c.gridAutoRows)+parseFloat(c.rowGap);if(!Number.isFinite(cellW)||!Number.isFinite(cellH))return;resizeStart.current={x:e.clientX,y:e.clientY,cellW,cellH};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerCancel={()=>{resizeStart.current=null;}} onPointerUp={e=>{const start=resizeStart.current;resizeStart.current=null;if(!start)return;const nextW=Math.max(1,Math.min(4,width+Math.round((e.clientX-start.x)/start.cellW))),nextH=Math.max(1,Math.min(3,height+Math.round((e.clientY-start.y)/start.cellH)));if(nextW!==width||nextH!==height)onResize(nextW,nextH);}} onKeyDown={e=>{const dx=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0,dy=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;if(dx||dy){e.preventDefault();const nextW=Math.max(1,Math.min(4,width+dx)),nextH=Math.max(1,Math.min(3,height+dy));if(nextW!==width||nextH!==height)onResize(nextW,nextH);}}}>↘</button></>}
 </article>;
}
export function App({host=false}:{host?:boolean}={}){
 const authPath=host?'/api/webdeck/auth':'/api/auth';
 const Root=host?'div':'main';
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[signedOut,setSignedOut]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState(''),[boardId,setBoardId]=useState(''),[folderId,setFolderId]=useState<string|null>(null),[search,setSearch]=useState(''),[editing,setEditing]=useState(false),[editor,setEditor]=useState<Editor|null>(null),[pending,setPending]=useState<WorkspaceMutation|null>(null);
 const [searchMode,setSearchMode]=useState<'local'|'web'>('local'),[webQuery,setWebQuery]=useState('');
 const [imageBusy,setImageBusy]=useState(false),[importPreview,setImportPreview]=useState<{workspace:Workspace;skipped:number}|null>(null);
 const importInput=useRef<HTMLInputElement>(null),imageGeneration=useRef(0);
 const lock=useRef(false),email=useRef<HTMLInputElement>(null),password=useRef<HTMLInputElement>(null);
 const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
 function clear(){imageGeneration.current++;setImportPreview(null);setSnapshot(null);setSignedOut(true);setPending(null);setEditor(null);setEditing(false);setBoardId('');setFolderId(null);setSearch('');setWebQuery('');setSearchMode('local');}
 async function load(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const res=await fetch('/api/webdeck/workspace',{credentials:'same-origin',cache:'no-store'});if(res.status===401){clear();return;}if(!res.ok)throw Error('读取失败，请重试');
   const data=await res.json(),w=validateWorkspace(data.workspace),r=revision(data.revision);setSnapshot({revision:r,workspace:w});setSignedOut(false);setPending(null);setEditor(null);setImportPreview(null);setStatus('已同步');setBoardId(old=>w.boards.some(b=>b.id===old)?old:w.boards[0]?.id??'');setFolderId(null);
  }catch(e){setError(e instanceof Error?e.message:'读取失败');}finally{lock.current=false;setBusy(false);setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 async function signIn(e:FormEvent){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const res=await fetch(authPath+'/sign-in/email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.current?.value,password:password.current?.value})});if(!res.ok)throw Error(res.status===429?'登录频繁，请稍后重试':'登录失败');}
  catch(e){setError(e instanceof Error?e.message:'登录失败');return;}finally{if(password.current)password.current.value='';lock.current=false;setBusy(false);}
  await load();
 }
 async function signOut(){if(lock.current)return;if(pending&&!window.confirm('存在未确认的修改，退出会清除当前页面记录。继续？'))return;lock.current=true;setBusy(true);setError('');try{const r=await fetch(authPath+'/sign-out',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok&&r.status!==401)throw Error('退出失败，请重试');clear();setStatus('');}catch(e){setError(e instanceof Error?e.message:'退出失败');}finally{lock.current=false;setBusy(false);}}
 async function submit(m:WorkspaceMutation){if(lock.current)return;lock.current=true;setBusy(true);setError('');setPending(m);
  try{const res=await fetch('/api/webdeck/mutations',{method:'POST',headers:{'Content-Type':'application/json','If-Match':tag(m.baseRevision)},body:JSON.stringify(m)});
   if(res.status===401){clear();setError('会话已失效，请重新登录');return;}
   if(res.status===409){setError('其他设备已修改数据，请刷新后重新操作。');return;}
   if(!res.ok)throw Error(res.status===422?'数据校验失败':'保存未确认，使用原操作重试或刷新');
   const body=await res.json(),r=revision(body.revision);
   if(body.status==='replayed'){lock.current=false;await load();return;}
   if(body.status!=='committed'||r!==m.baseRevision+1)throw Error('保存结果未确认');
   setSnapshot({revision:r,workspace:m.workspace});setPending(null);setEditor(null);setImportPreview(null);setStatus('已保存');setBoardId(old=>m.workspace.boards.some(b=>b.id===old)?old:m.workspace.boards[0]?.id??'');setFolderId(old=>old&&m.workspace.folders.some(f=>f.id===old)?old:null);
  }catch(e){setError(e instanceof Error?e.message:'保存失败');}finally{lock.current=false;setBusy(false);}
 }
 function save(w:Workspace){if(!snapshot||pending||busy)return;try{void submit({operationId:crypto.randomUUID(),baseRevision:snapshot.revision,workspace:validateWorkspace(w)});}catch(e){setError(e instanceof Error?e.message:'数据校验失败');}}
 const w=snapshot?.workspace;
 const board=w?.boards.find(b=>b.id===boardId)??w?.boards[0];
 const folder=w?.folders.find(f=>f.id===folderId&&f.boardId===board?.id);
 const currentFolder=folder?.id??null;
 const items=w&&board?tiles(w,board.id,currentFolder):[];
 const disabled=busy||!!pending||imageBusy;
 const openNew=(kind:Editor['kind'])=>{setEditor({kind,id:'',title:'',url:'',destination:currentFolder??''});setError('');};
 function openEdit(t:Tile){setError('');setEditor(t.kind==='folder'?{kind:'folder',id:t.value.id,title:t.value.name,url:'',destination:t.value.parentId??''}:{kind:'bookmark',id:t.value.id,title:t.value.title,url:t.value.url,destination:t.value.folderId??'',image:t.value.icon});}
 function saveEditor(e:FormEvent){e.preventDefault();if(!editor||!w||disabled)return;try{
  const id=editor.id||crypto.randomUUID(),title=editor.title.trim();
  if(editor.kind==='board'){const old=w.boards.find(b=>b.id===id);save(putBoard(w,{id,name:title,position:old?.position??Math.max(-1,...w.boards.map(b=>b.position))+1,...(editor.image?{wallpaper:editor.image}:{})}));return;}
  if(!board)return;const destination=editor.destination||null;
  if(editor.kind==='folder'){const old=w.folders.find(f=>f.id===id);save(putFolder(w,{id,boardId:board.id,parentId:destination,name:title,position:old&&old.parentId===destination?old.position:nextPosition(w,board.id,destination),width:old?.width,height:old?.height}));}
  else{const old=w.bookmarks.find(b=>b.id===id);save(putBookmark(w,{id,boardId:board.id,folderId:destination,title,url:editor.url.trim(),position:old&&old.folderId===destination?old.position:nextPosition(w,board.id,destination),...(editor.image?{icon:editor.image}:{}),width:old?.width,height:old?.height}));}
 }catch(e){setError(e instanceof Error?e.message:'数据校验失败');}}
 async function uploadImage(file:File){if(!editor||disabled||editor.kind==='folder')return;const generation=++imageGeneration.current,kind=editor.kind==='board'?'wallpaper':'icon';setImageBusy(true);setError('');try{const image=await compressImage(file,kind);if(generation===imageGeneration.current)setEditor(old=>old?{...old,image}:null);}catch(e){setError(e instanceof Error?e.message:'图片处理失败');}finally{setImageBusy(false);}}
 async function prepareImport(file:File){if(!w||disabled)return;setError('');setImportPreview(null);if(file.size>2*1024*1024){setError('导入文件超过 2 MiB');return;}setImageBusy(true);try{const parsed=parseImport(await file.text(),()=>crypto.randomUUID());if(!parsed.workspace.boards.length)throw Error('没有可导入的桌面或收藏');mergeImport(w,parsed.workspace,()=>crypto.randomUUID());setEditor(null);setImportPreview(parsed);}catch(e){setError(e instanceof Error?e.message:'导入失败');}finally{setImageBusy(false);}}
 function download(format:'json'|'html'){if(!w)return;const text=format==='json'?exportJson(w):exportHtml(w);const url=URL.createObjectURL(new Blob([text],{type:format==='json'?'application/json':'text/html;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='webdeck-bookmarks.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function deleteEditor(){if(!editor?.id||!w||disabled||!window.confirm('确认删除 '+editor.title+'？'))return;try{save(removeItem(w,editor.kind,editor.id));}catch(e){setError(e instanceof Error?e.message:'请先清空容器');}}
 function dragEnd({active,over}:DragEndEvent){if(!w||!board||!over||active.id===over.id||disabled)return;try{const target=String(over.id);const next=target.startsWith(dropPrefix)?moveTile(w,board.id,currentFolder,String(active.id),target===dropPrefix+'root'?null:target.slice(dropPrefix.length)):reorderTiles(w,board.id,currentFolder,String(active.id),target);if(next!==w)save(next);}catch(e){setError(e instanceof Error?e.message:'拖拽失败');}}
 const searchResults=w&&search.trim()?w.bookmarks.filter(b=>(b.title+' '+b.url).toLowerCase().includes(search.trim().toLowerCase())).slice(0,100):[];
 const folderChoices=w&&board?w.folders.filter(f=>f.boardId===board.id&&(editor?.kind!=='folder'||(!f.parentId&&f.id!==editor.id))):[];
 if(loading)return <Root className="center"><p role="status">正在读取 WebDeck…</p></Root>;
 if(signedOut)return <Root className="center"><form className="login panel" onSubmit={signIn}><span className="eyebrow">LifeOS / WebDeck</span><h1>我的收藏桌面</h1><p>登录后使用同一份跨设备收藏。</p><label>邮箱<input ref={email} type="email" required autoComplete="username"/></label><label>密码<input ref={password} type="password" required autoComplete="current-password"/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>登录</button></form></Root>;
 if(!w)return <Root className="center"><div className="panel"><h1>WebDeck</h1><p role="alert">{error||'工作区不可用'}</p><button onClick={()=>void load()} disabled={busy}>重新读取</button></div></Root>;
 return <Root className={board?.wallpaper?"desktop has-wallpaper":"desktop"} style={board?.wallpaper?{backgroundImage:"linear-gradient(rgba(15,22,32,.62),rgba(15,22,32,.62)),url("+board.wallpaper+")"}:undefined}>
 <header><div><span className="eyebrow">LifeOS / WebDeck</span><h1>网页收藏</h1></div><div className="actions"><button onClick={()=>{if(!pending||window.confirm('刷新会丢弃未确认的本次修改，继续？'))void load();}} disabled={busy||imageBusy}>同步</button><button onClick={()=>setEditing(v=>!v)} disabled={disabled}>{editing?'完成编辑':'编辑桌面'}</button><button onClick={()=>void signOut()} disabled={busy||imageBusy}>退出</button></div></header>
 <div className="status" role="status">{busy?'正在处理…':status} · v{snapshot!.revision}</div>
 {error&&<div className="notice" role="alert">{error}{pending&&<button disabled={busy} onClick={()=>void submit(pending)}>重试同一操作</button>}</div>}
 <section className="search"><form action="https://www.google.com/search" method="get" target="_blank" rel="noopener noreferrer" onSubmit={e=>{if(searchMode==='local'||!webQuery.trim())e.preventDefault();}}><select aria-label="搜索范围" value={searchMode} onChange={e=>{setSearchMode(e.target.value==='web'?'web':'local');setSearch('');}}><option value="local">收藏</option><option value="web">网页</option></select>{searchMode==='local'?<input aria-label="搜索收藏" placeholder="搜索收藏名称或网址" value={search} onChange={e=>setSearch(e.target.value)}/>:<input name="q" aria-label="网页搜索" placeholder="搜索网页" value={webQuery} onChange={e=>setWebQuery(e.target.value)}/>}<button type="submit">搜索</button></form></section>
 <div className="layout"><section className="content">
 {search.trim()?<><h2>收藏搜索结果</h2><div className="results">{searchResults.map(b=><a key={b.id} href={b.url} target="_blank" rel="noopener noreferrer">{b.title}<small>{b.url}</small></a>)}{!searchResults.length&&<p>没有匹配的收藏</p>}</div></>:board?<><div className="toolbar"><div><h2>{board.name}{folder?' / '+folder.name:''}</h2>{folder&&<button onClick={()=>setFolderId(folder.parentId)}>上一级</button>}</div>{editing&&<div className="actions"><button disabled={disabled} onClick={()=>importInput.current?.click()}>导入收藏</button><button disabled={disabled} onClick={()=>download('json')}>导出 JSON</button><button disabled={disabled} onClick={()=>download('html')}>导出 HTML</button><button disabled={disabled} onClick={()=>openNew('bookmark')}>添加网站</button><button disabled={disabled||!!folder?.parentId} onClick={()=>openNew('folder')}>新建文件夹</button><button disabled={disabled} onClick={()=>setEditor({kind:'board',id:board.id,title:board.name,url:'',destination:'',image:board.wallpaper})}>桌面设置</button></div>}</div>
 <DndContext sensors={sensors} collisionDetection={detectCollision} onDragEnd={dragEnd}>{editing&&folder&&<FolderDrop id={folder.parentId} title="上一级" disabled={disabled}/>}<SortableContext items={items.map(t=>t.value.id)} strategy={rectSortingStrategy}><div className="grid">{items.map(t=><TileCard key={t.value.id} tile={t} childrenTiles={t.kind==='folder'?tiles(w,board.id,t.value.id):[]} editing={editing} busy={disabled} onOpen={()=>setFolderId(t.value.id)} onOpenChild={setFolderId} onEdit={()=>openEdit(t)} onResize={(width,height)=>{try{save(resizeTile(w,board.id,currentFolder,t.value.id,width,height));}catch(e){setError(e instanceof Error?e.message:'尺寸调整失败');}}}/>)}</div></SortableContext></DndContext>
 {!items.length&&<div className="empty"><p>当前桌面暂无收藏。</p><button disabled={disabled} onClick={()=>{setEditing(true);openNew('bookmark');}}>添加第一个网站</button></div>}</>:<div className="empty"><h2>创建你的第一张桌面</h2><button disabled={disabled} className="primary" onClick={()=>{setEditing(true);openNew('board');}}>新建桌面</button><button disabled={disabled} onClick={()=>importInput.current?.click()}>导入收藏</button></div>}
 </section><nav className="rail" aria-label="桌面分组"><span>桌面</span>{w.boards.map(b=><button key={b.id} aria-current={board?.id===b.id?'page':undefined} disabled={imageBusy} onClick={()=>{setBoardId(b.id);setFolderId(null);setSearch('');setEditor(null);}}>{b.name}</button>)}<button disabled={disabled} onClick={()=>{setEditing(true);openNew('board');}}>＋ 新建桌面</button></nav></div>
 <input type="file" hidden ref={importInput} accept=".json,.html,.htm,application/json,text/html" aria-label="选择收藏导入文件" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void prepareImport(file);}}/>
 {importPreview&&<section className="editor panel" aria-label="导入预览"><h2>导入预览</h2><p>{importPreview.workspace.boards.length} 张桌面 · {importPreview.workspace.folders.length} 个文件夹 · {importPreview.workspace.bookmarks.length} 个收藏</p><p>跳过 {importPreview.skipped} 条非法或不支持的网址。全部作为新桌面添加，保留原数据。</p><div className="actions"><button className="primary" disabled={disabled} onClick={()=>{try{save(mergeImport(w,importPreview.workspace,()=>crypto.randomUUID()));}catch(e){setError(e instanceof Error?e.message:'导入失败');}}}>确认导入</button><button disabled={disabled} onClick={()=>setImportPreview(null)}>取消导入</button></div></section>}
 {editor&&<section className="editor panel" aria-label="收藏编辑"><form onSubmit={saveEditor}><h2>{editor.id?'编辑':'新建'}{editor.kind==='board'?'桌面':editor.kind==='folder'?'文件夹':'网站'}</h2><label>名称<input autoFocus required maxLength={160} value={editor.title} onChange={e=>setEditor({...editor,title:e.target.value})}/></label>{editor.kind==='bookmark'&&<label>网址<input type="url" required maxLength={2048} value={editor.url} onChange={e=>setEditor({...editor,url:e.target.value})}/></label>}{editor.kind!=='folder'&&<label>{editor.kind==='board'?'桌面壁纸':'自定义图标'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void uploadImage(file);}}/></label>}{editor.image&&<div className="image-preview"><img src={editor.image} alt={editor.kind==='board'?'壁纸预览':'图标预览'}/><button type="button" disabled={disabled} onClick={()=>setEditor({...editor,image:undefined})}>移除图片</button></div>}{editor.kind!=='board'&&<label>位置<select value={editor.destination} onChange={e=>setEditor({...editor,destination:e.target.value})}><option value="">桌面根目录</option>{folderChoices.map(f=><option key={f.id} value={f.id}>{f.parentId?'↳ ':''}{f.name}</option>)}</select></label>}<div className="actions"><button className="primary" disabled={disabled} type="submit">保存</button><button type="button" disabled={disabled} onClick={()=>setEditor(null)}>取消</button>{editor.id&&<button className="danger" type="button" disabled={disabled} onClick={deleteEditor}>删除</button>}</div></form></section>}
 <footer>WebDeck · PostgreSQL · <a href={host?"/api/webdeck/license":"/licenses/homarr-grid.txt"} target="_blank" rel="noopener noreferrer">开源许可</a></footer>
 </Root>;
}
