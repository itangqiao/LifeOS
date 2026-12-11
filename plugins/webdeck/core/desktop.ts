import {validateWorkspace,type Workspace,type Board,type Folder,type Bookmark,InvalidWorkspace} from './model.ts';
import {beginGridTransaction,previewGridMove,commitGridTransaction} from '../vendor/homarr-grid/engine.ts';
export type Tile={kind:'folder';value:Folder}|{kind:'bookmark';value:Bookmark};
export function tiles(w:Workspace,boardId:string,folderId:string|null):Tile[]{
 return [...w.folders.filter(f=>f.boardId===boardId&&f.parentId===folderId).map(value=>({kind:'folder' as const,value})),...w.bookmarks.filter(b=>b.boardId===boardId&&b.folderId===folderId).map(value=>({kind:'bookmark' as const,value}))].sort((a,b)=>a.value.position-b.value.position||a.value.id.localeCompare(b.value.id));
}
export function nextPosition(w:Workspace,boardId:string,folderId:string|null){return Math.max(-1,...tiles(w,boardId,folderId).map(t=>t.value.position))+1;}
export function putBoard(w:Workspace,b:Board){return validateWorkspace({...w,boards:[...w.boards.filter(x=>x.id!==b.id),b]});}
export function putFolder(w:Workspace,f:Folder){return validateWorkspace({...w,folders:[...w.folders.filter(x=>x.id!==f.id),f]});}
export function putBookmark(w:Workspace,b:Bookmark){return validateWorkspace({...w,bookmarks:[...w.bookmarks.filter(x=>x.id!==b.id),b]});}
export function removeItem(w:Workspace,kind:'board'|'folder'|'bookmark',id:string){
 if(kind==='board'){if(w.folders.some(f=>f.boardId===id)||w.bookmarks.some(b=>b.boardId===id))throw new InvalidWorkspace('请先清空桌面');return validateWorkspace({...w,boards:w.boards.filter(b=>b.id!==id)});}
 if(kind==='folder'){if(w.folders.some(f=>f.parentId===id)||w.bookmarks.some(b=>b.folderId===id))throw new InvalidWorkspace('请先清空文件夹');return validateWorkspace({...w,folders:w.folders.filter(f=>f.id!==id)});}
 return validateWorkspace({...w,bookmarks:w.bookmarks.filter(b=>b.id!==id)});
}
export function reorderTiles(w:Workspace,boardId:string,folderId:string|null,activeId:string,targetId:string){
 const items=tiles(w,boardId,folderId),a=items.findIndex(t=>t.value.id===activeId),b=items.findIndex(t=>t.value.id===targetId);
 if(a<0||b<0||a===b)return w;
 const columns=4,placements=items.map((t,i)=>({id:t.value.id,x:i%columns,y:Math.floor(i/columns),w:1,h:1}));
 const tx=beginGridTransaction({grids:[{id:'desktop',columnCount:columns,placements}]},{activeId});
 const p=previewGridMove(tx,{targetGridId:'desktop',x:b%columns,y:Math.floor(b/columns)});if(!p.accepted)throw new InvalidWorkspace('布局操作被拒绝');
 const order=new Map([...commitGridTransaction(p.transaction).grids[0].placements].sort((a,b)=>a.y-b.y||a.x-b.x).map((x,i)=>[x.id,i]));
 return validateWorkspace({...w,folders:w.folders.map(f=>order.has(f.id)?{...f,position:order.get(f.id)!}:f),bookmarks:w.bookmarks.map(b=>order.has(b.id)?{...b,position:order.get(b.id)!}:b)});
}

/** Move inside a board, including folder trees. validateWorkspace rejects self/descendant/depth violations atomically. */
export function moveTile(w:Workspace,boardId:string,sourceFolder:string|null,activeId:string,destination:string|null){
 const active=tiles(w,boardId,sourceFolder).find(t=>t.value.id===activeId);
 if(!active||sourceFolder===destination)return w;
 const position=nextPosition(w,boardId,destination);
 return active.kind==='folder'?putFolder(w,{...active.value,parentId:destination,position}):putBookmark(w,{...active.value,folderId:destination,position});
}
export function resizeTile(w:Workspace,boardId:string,folderId:string|null,id:string,width:number,height:number){
 const active=tiles(w,boardId,folderId).find(t=>t.value.id===id);if(!active)return w;
 return active.kind==='folder'?putFolder(w,{...active.value,width,height}):putBookmark(w,{...active.value,width,height});
}
