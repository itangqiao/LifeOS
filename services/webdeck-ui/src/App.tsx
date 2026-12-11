import {useEffect,useRef,useState,type FormEvent} from 'react';
import {DndContext,closestCenter,KeyboardSensor,PointerSensor,useSensor,useSensors,type DragEndEvent} from '@dnd-kit/core';
import {SortableContext,rectSortingStrategy,sortableKeyboardCoordinates,useSortable} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {validateWorkspace,revision,type Workspace,type WorkspaceMutation} from '../../../plugins/webdeck/core/model.ts';
import {tiles,nextPosition,putBoard,putFolder,putBookmark,removeItem,reorderTiles,type Tile} from '../../../plugins/webdeck/core/desktop.ts';
type Snapshot={revision:number;workspace:Workspace};
type Editor={kind:'board'|'folder'|'bookmark';id:string;title:string;url:string;destination:string};
const tag=(r:number)=>'"wd-'+r+'"';
function TileCard({tile,editing,busy,onOpen,onEdit}:{tile:Tile;editing:boolean;busy:boolean;onOpen:()=>void;onEdit:()=>void}){
 const s=useSortable({id:tile.value.id,disabled:!editing||busy});
 const title=tile.kind==='folder'?tile.value.name:tile.value.title;
 return <article ref={s.setNodeRef} data-tile-id={tile.value.id} className="tile" style={{transform:CSS.Transform.toString(s.transform),transition:s.transition,opacity:s.isDragging?0.55:1}}>
  {editing&&<button className="drag" type="button" aria-label={'移动 '+title} ref={s.setActivatorNodeRef} {...s.attributes} {...s.listeners} disabled={busy}>⠿</button>}
  {tile.kind==='folder'?<button className="tile-link" type="button" onClick={onOpen}><span className="glyph folder-glyph">▦</span><span>{title}</span><small>文件夹</small></button>:<a className="tile-link" href={tile.value.url} target="_blank" rel="noopener noreferrer"><span className="glyph">{title.slice(0,1).toUpperCase()}</span><span>{title}</span><small>{new URL(tile.value.url).hostname}</small></a>}
  {editing&&<button type="button" className="edit" disabled={busy} onClick={onEdit} aria-label={'编辑 '+title}>编辑</button>}
 </article>;
}
export function App(){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[signedOut,setSignedOut]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState(''),[boardId,setBoardId]=useState(''),[folderId,setFolderId]=useState<string|null>(null),[search,setSearch]=useState(''),[editing,setEditing]=useState(false),[editor,setEditor]=useState<Editor|null>(null),[pending,setPending]=useState<WorkspaceMutation|null>(null);
 const lock=useRef(false),email=useRef<HTMLInputElement>(null),password=useRef<HTMLInputElement>(null);
 const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
 function clear(){setSnapshot(null);setSignedOut(true);setPending(null);setEditor(null);setEditing(false);setBoardId('');setFolderId(null);setSearch('');}
 async function load(){
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const res=await fetch('/api/webdeck/workspace',{credentials:'same-origin',cache:'no-store'});if(res.status===401){clear();return;}if(!res.ok)throw Error('读取失败，请重试');
   const data=await res.json(),w=validateWorkspace(data.workspace),r=revision(data.revision);setSnapshot({revision:r,workspace:w});setSignedOut(false);setPending(null);setEditor(null);setStatus('已同步');setBoardId(old=>w.boards.some(b=>b.id===old)?old:w.boards[0]?.id??'');setFolderId(null);
  }catch(e){setError(e instanceof Error?e.message:'读取失败');}finally{lock.current=false;setBusy(false);setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 async function signIn(e:FormEvent){e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{const res=await fetch('/api/auth/sign-in/email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:email.current?.value,password:password.current?.value})});if(!res.ok)throw Error(res.status===429?'登录频繁，请稍后重试':'登录失败');}
  catch(e){setError(e instanceof Error?e.message:'登录失败');return;}finally{if(password.current)password.current.value='';lock.current=false;setBusy(false);}
  await load();
 }
 async function signOut(){if(lock.current)return;if(pending&&!window.confirm('存在未确认的修改，退出会清除当前页面记录。继续？'))return;lock.current=true;setBusy(true);setError('');try{const r=await fetch('/api/auth/sign-out',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok&&r.status!==401)throw Error('退出失败，请重试');clear();setStatus('');}catch(e){setError(e instanceof Error?e.message:'退出失败');}finally{lock.current=false;setBusy(false);}}
 async function submit(m:WorkspaceMutation){if(lock.current)return;lock.current=true;setBusy(true);setError('');setPending(m);
  try{const res=await fetch('/api/webdeck/mutations',{method:'POST',headers:{'Content-Type':'application/json','If-Match':tag(m.baseRevision)},body:JSON.stringify(m)});
   if(res.status===401){clear();setError('会话已失效，请重新登录');return;}
   if(res.status===409){setError('其他设备已修改数据，请刷新后重新操作。');return;}
   if(!res.ok)throw Error(res.status===422?'数据校验失败':'保存未确认，使用原操作重试或刷新');
   const body=await res.json(),r=revision(body.revision);
   if(body.status==='replayed'){lock.current=false;await load();return;}
   if(body.status!=='committed'||r!==m.baseRevision+1)throw Error('保存结果未确认');
   setSnapshot({revision:r,workspace:m.workspace});setPending(null);setEditor(null);setStatus('已保存 · 版本 '+r);setBoardId(old=>m.workspace.boards.some(b=>b.id===old)?old:m.workspace.boards[0]?.id??'');setFolderId(old=>old&&m.workspace.folders.some(f=>f.id===old)?old:null);
  }catch(e){setError(e instanceof Error?e.message:'保存失败');}finally{lock.current=false;setBusy(false);}
 }
 function save(w:Workspace){if(!snapshot||pending||busy)return;try{void submit({operationId:crypto.randomUUID(),baseRevision:snapshot.revision,workspace:validateWorkspace(w)});}catch(e){setError(e instanceof Error?e.message:'数据校验失败');}}
 const w=snapshot?.workspace;
 const board=w?.boards.find(b=>b.id===boardId)??w?.boards[0];
 const folder=w?.folders.find(f=>f.id===folderId&&f.boardId===board?.id);
 const currentFolder=folder?.id??null;
 const items=w&&board?tiles(w,board.id,currentFolder):[];
 const disabled=busy||!!pending;
 const openNew=(kind:Editor['kind'])=>{setEditor({kind,id:'',title:'',url:'',destination:currentFolder??''});setError('');};
 function openEdit(t:Tile){setError('');setEditor(t.kind==='folder'?{kind:'folder',id:t.value.id,title:t.value.name,url:'',destination:t.value.parentId??''}:{kind:'bookmark',id:t.value.id,title:t.value.title,url:t.value.url,destination:t.value.folderId??''});}
 function saveEditor(e:FormEvent){e.preventDefault();if(!editor||!w||disabled)return;try{
  const id=editor.id||crypto.randomUUID(),title=editor.title.trim();
  if(editor.kind==='board'){const old=w.boards.find(b=>b.id===id);save(putBoard(w,{id,name:title,position:old?.position??Math.max(-1,...w.boards.map(b=>b.position))+1}));return;}
  if(!board)return;const destination=editor.destination||null;
  if(editor.kind==='folder'){const old=w.folders.find(f=>f.id===id);save(putFolder(w,{id,boardId:board.id,parentId:destination,name:title,position:old&&old.parentId===destination?old.position:nextPosition(w,board.id,destination)}));}
  else{const old=w.bookmarks.find(b=>b.id===id);save(putBookmark(w,{id,boardId:board.id,folderId:destination,title,url:editor.url.trim(),position:old&&old.folderId===destination?old.position:nextPosition(w,board.id,destination)}));}
 }catch(e){setError(e instanceof Error?e.message:'数据校验失败');}}
 function deleteEditor(){if(!editor?.id||!w||disabled||!window.confirm('确认删除 '+editor.title+'？'))return;try{save(removeItem(w,editor.kind,editor.id));}catch(e){setError(e instanceof Error?e.message:'请先清空容器');}}
 function dragEnd({active,over}:DragEndEvent){if(!w||!board||!over||active.id===over.id||disabled)return;try{save(reorderTiles(w,board.id,currentFolder,String(active.id),String(over.id)));}catch(e){setError(e instanceof Error?e.message:'拖拽失败');}}
 const searchResults=w&&search.trim()?w.bookmarks.filter(b=>(b.title+' '+b.url).toLowerCase().includes(search.trim().toLowerCase())).slice(0,100):[];
 const folderChoices=w&&board?w.folders.filter(f=>f.boardId===board.id&&(editor?.kind!=='folder'||(!f.parentId&&f.id!==editor.id))):[];
 if(loading)return <main className="center"><p role="status">正在读取 WebDeck…</p></main>;
 if(signedOut)return <main className="center"><form className="login panel" onSubmit={signIn}><span className="eyebrow">LifeOS / WebDeck</span><h1>我的收藏桌面</h1><p>登录后使用同一份跨设备收藏。</p><label>邮箱<input ref={email} type="email" required autoComplete="username"/></label><label>密码<input ref={password} type="password" required autoComplete="current-password"/></label>{error&&<p role="alert">{error}</p>}<button className="primary" disabled={busy}>登录</button></form></main>;
 if(!w)return <main className="center"><div className="panel"><h1>WebDeck</h1><p role="alert">{error||'工作区不可用'}</p><button onClick={()=>void load()} disabled={busy}>重新读取</button></div></main>;
 return <main className="desktop">
 <header><div><span className="eyebrow">LifeOS / WebDeck</span><h1>网页收藏</h1></div><div className="actions"><button onClick={()=>{if(!pending||window.confirm('刷新会丢弃未确认的本次修改，继续？'))void load();}} disabled={busy}>同步</button><button onClick={()=>setEditing(v=>!v)} disabled={disabled}>{editing?'完成编辑':'编辑桌面'}</button><button onClick={()=>void signOut()} disabled={busy}>退出</button></div></header>
 <div className="status" role="status">{busy?'正在处理…':status} · v{snapshot!.revision}</div>
 {error&&<div className="notice" role="alert">{error}{pending&&<button disabled={busy} onClick={()=>void submit(pending)}>重试同一操作</button>}</div>}
 <section className="search"><input aria-label="搜索收藏" placeholder="搜索收藏名称或网址" value={search} onChange={e=>setSearch(e.target.value)}/><form action="https://www.google.com/search" method="get" target="_blank" rel="noopener noreferrer"><input name="q" aria-label="网页搜索" placeholder="网页搜索"/><button type="submit">搜索</button></form></section>
 <div className="layout"><section className="content">
 {search.trim()?<><h2>收藏搜索结果</h2><div className="results">{searchResults.map(b=><a key={b.id} href={b.url} target="_blank" rel="noopener noreferrer">{b.title}<small>{b.url}</small></a>)}{!searchResults.length&&<p>没有匹配的收藏</p>}</div></>:board?<><div className="toolbar"><div><h2>{board.name}{folder?' / '+folder.name:''}</h2>{folder&&<button onClick={()=>setFolderId(folder.parentId)}>上一级</button>}</div>{editing&&<div className="actions"><button disabled={disabled} onClick={()=>openNew('bookmark')}>添加网站</button><button disabled={disabled||!!folder?.parentId} onClick={()=>openNew('folder')}>新建文件夹</button><button disabled={disabled} onClick={()=>setEditor({kind:'board',id:board.id,title:board.name,url:'',destination:''})}>桌面设置</button></div>}</div>
 <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}><SortableContext items={items.map(t=>t.value.id)} strategy={rectSortingStrategy}><div className="grid">{items.map(t=><TileCard key={t.value.id} tile={t} editing={editing} busy={disabled} onOpen={()=>setFolderId(t.value.id)} onEdit={()=>openEdit(t)}/>)}</div></SortableContext></DndContext>
 {!items.length&&<div className="empty"><p>当前桌面暂无收藏。</p><button disabled={disabled} onClick={()=>{setEditing(true);openNew('bookmark');}}>添加第一个网站</button></div>}</>:<div className="empty"><h2>创建你的第一张桌面</h2><button disabled={disabled} className="primary" onClick={()=>{setEditing(true);openNew('board');}}>新建桌面</button></div>}
 </section><nav className="rail" aria-label="桌面分组"><span>桌面</span>{w.boards.map(b=><button key={b.id} aria-current={board?.id===b.id?'page':undefined} onClick={()=>{setBoardId(b.id);setFolderId(null);setSearch('');setEditor(null);}}>{b.name}</button>)}<button disabled={disabled} onClick={()=>{setEditing(true);openNew('board');}}>＋ 新建桌面</button></nav></div>
 {editor&&<section className="editor panel" aria-label="收藏编辑"><form onSubmit={saveEditor}><h2>{editor.id?'编辑':'新建'}{editor.kind==='board'?'桌面':editor.kind==='folder'?'文件夹':'网站'}</h2><label>名称<input autoFocus required maxLength={160} value={editor.title} onChange={e=>setEditor({...editor,title:e.target.value})}/></label>{editor.kind==='bookmark'&&<label>网址<input type="url" required maxLength={2048} value={editor.url} onChange={e=>setEditor({...editor,url:e.target.value})}/></label>}{editor.kind!=='board'&&<label>位置<select value={editor.destination} onChange={e=>setEditor({...editor,destination:e.target.value})}><option value="">桌面根目录</option>{folderChoices.map(f=><option key={f.id} value={f.id}>{f.parentId?'↳ ':''}{f.name}</option>)}</select></label>}<div className="actions"><button className="primary" disabled={disabled} type="submit">保存</button><button type="button" disabled={disabled} onClick={()=>setEditor(null)}>取消</button>{editor.id&&<button className="danger" type="button" disabled={disabled} onClick={deleteEditor}>删除</button>}</div></form></section>}
 <footer>WebDeck · PostgreSQL · <a href="/licenses/homarr-grid.txt" target="_blank" rel="noopener noreferrer">开源许可</a></footer>
 </main>;
}
