import {bookmarkUrl,validateWorkspace,InvalidWorkspace,limits,type Workspace,type Folder} from './model.ts';
const empty=():Workspace=>({boards:[],folders:[],bookmarks:[]});
const bytes=(s:string)=>new TextEncoder().encode(s).length;
const bounded=(s:string)=>{if(bytes(s)>limits.bytes)throw new InvalidWorkspace('导入文件超过 2 MiB');};
const decode=(s:string)=>s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,(_,x:string)=>{const n=x.toLowerCase();if(n[0]==='#'){const cp=n[1]==='x'?parseInt(n.slice(2),16):parseInt(n.slice(1),10);return cp>0&&cp<=0x10ffff&&!(cp>=0xd800&&cp<=0xdfff)?String.fromCodePoint(cp):'�';}return ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '} as Record<string,string>)[n]??'';});
const encode=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function exportJson(w:Workspace){return JSON.stringify({format:'webdeck',version:1,workspace:validateWorkspace(w)});}
export function exportHtml(w:Workspace){
 const v=validateWorkspace(w);
 const tree=(boardId:string,parentId:string|null):string=>[...v.folders.filter(f=>f.boardId===boardId&&f.parentId===parentId).map(f=>({position:f.position,id:f.id,html:'<DT><H3>'+encode(f.name)+'</H3>\n<DL><p>\n'+tree(boardId,f.id)+'\n</DL><p>'})),...v.bookmarks.filter(b=>b.boardId===boardId&&b.folderId===parentId).map(b=>({position:b.position,id:b.id,html:'<DT><A HREF="'+encode(b.url)+'">'+encode(b.title)+'</A>'}))].sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id)).map(x=>x.html).join('\n');
 return '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>WebDeck bookmarks</TITLE>\n<H1>WebDeck bookmarks</H1>\n<DL><p>\n'+v.boards.map(b=>'<DT><H3>'+encode(b.name)+'</H3>\n<DL><p>\n'+tree(b.id,null)+'\n</DL><p>').join('\n')+'\n</DL><p>';
}
/** Restricted Netscape bookmark interchange parser. No HTML DOM, scripts, remote resources or event handlers. */
export function parseHtml(text:string,id:()=>string):{workspace:Workspace;skipped:number}{
 bounded(text);if(!/<!DOCTYPE\s+NETSCAPE-Bookmark-file-1\s*>/i.test(text))throw new InvalidWorkspace('请选择浏览器书签 HTML 文件');
 const w=empty();let root:string|null=null;let pending:{name:string}|null=null;const stack:(string|null)[]=[];let skipped=0,started=false,closed=false;
 const token=/<H3\b[^>]*>([\s\S]*?)<\/H3\s*>|<A\b([^>]*)>([\s\S]*?)<\/A\s*>|<(\/?)DL\b[^>]*>/gi;
 const name=(s:string)=>decode(s.replace(/<[^>]*>/g,'')).trim().slice(0,160)||'未命名';
 const addBoard=(n:string)=>{if(w.boards.length>=limits.boards)throw new InvalidWorkspace('桌面数量超限');const b={id:id(),name:n,position:w.boards.length};w.boards.push(b);return b.id;};
 const currentFolder=()=>stack.length>=3?stack[stack.length-1]:null;
 const pos=(b:string,p:string|null)=>w.folders.filter(f=>f.boardId===b&&f.parentId===p).length+w.bookmarks.filter(x=>x.boardId===b&&x.folderId===p).length;
 for(const t of text.matchAll(token)){
  if(t[4]!==undefined){
   if(t[4]==='/'){if(!stack.length||pending)throw new InvalidWorkspace('书签目录结构无效');stack.pop();if(stack.length===1)root=null;if(!stack.length)closed=true;continue;}
   if(closed)throw new InvalidWorkspace('书签目录结构无效');
   if(!started){started=true;stack.push(null);continue;}
   if(!pending)throw new InvalidWorkspace('书签目录缺少名称');
   if(stack.length===1){root=addBoard(pending.name);stack.push(null);}
   else {if(!root||stack.length>3||w.folders.length>=limits.folders)throw new InvalidWorkspace('书签文件夹超过两层或数量超限');const parentId=currentFolder();const f:Folder={id:id(),boardId:root,parentId,name:pending.name,position:pos(root,parentId)};w.folders.push(f);stack.push(f.id);}
   pending=null;continue;
  }
  if(!started||closed||pending)throw new InvalidWorkspace('书签目录结构无效');
  if(t[1]!==undefined){pending={name:name(t[1])};continue;}
  if(t[2]!==undefined){const href=/\bHREF\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(t[2]);let url:string;
   try{url=bookmarkUrl(decode(href?.[1]??href?.[2]??''));}catch{skipped++;continue;}
   if(w.bookmarks.length>=limits.bookmarks)throw new InvalidWorkspace('收藏数量超限');
   const b=root??(w.boards.find(x=>x.name==='导入书签')?.id??addBoard('导入书签')),folderId=currentFolder();
   w.bookmarks.push({id:id(),boardId:b,folderId,title:name(t[3]??''),url,position:pos(b,folderId)});
  }
 }
 if(!started||!closed||stack.length||pending)throw new InvalidWorkspace('书签目录结构无效');
 return {workspace:validateWorkspace(w),skipped};
}
export function parseImport(text:string,id:()=>string){
 bounded(text);if(text.trimStart().startsWith('<'))return parseHtml(text,id);
 let value:unknown;try{value=JSON.parse(text);}catch{throw new InvalidWorkspace('无效的 WebDeck JSON 文件');}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3||!('format'in value)||value.format!=='webdeck'||!('version'in value)||value.version!==1||!('workspace'in value))throw new InvalidWorkspace('不支持的导入格式');
 return {workspace:validateWorkspace(value.workspace),skipped:0};
}
/** Additive, non-destructive import. Fresh IDs and board positions; incoming data never replaces existing boards. */
export function mergeImport(current:Workspace,incoming:Workspace,id:()=>string):Workspace{
 const a=validateWorkspace(current),b=validateWorkspace(incoming),map=new Map<string,string>();for(const x of [...b.boards,...b.folders,...b.bookmarks])map.set(x.id,id());
 const lookup=(key:string)=>map.get(key)!;let p=Math.max(-1,...a.boards.map(x=>x.position))+1;
 return validateWorkspace({boards:[...a.boards,...b.boards.map(x=>({...x,id:lookup(x.id),position:p++}))],folders:[...a.folders,...b.folders.map(x=>({...x,id:lookup(x.id),boardId:lookup(x.boardId),parentId:x.parentId?lookup(x.parentId):null}))],bookmarks:[...a.bookmarks,...b.bookmarks.map(x=>({...x,id:lookup(x.id),boardId:lookup(x.boardId),folderId:x.folderId?lookup(x.folderId):null}))]});
}
