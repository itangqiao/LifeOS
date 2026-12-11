import {validateImage} from './images.ts';
/** WebDeck transport-neutral domain snapshot v1. No browser, Next or database dependency. */
export type Board={id:string;name:string;position:number;wallpaper?:string};
export type TileSize={width?:number;height?:number};
export type Folder=TileSize&{id:string;boardId:string;parentId:string|null;name:string;position:number};
export type Bookmark=TileSize&{id:string;boardId:string;folderId:string|null;title:string;url:string;position:number;icon?:string};
export type Workspace={boards:Board[];folders:Folder[];bookmarks:Bookmark[]};
export const limits={boards:50,folders:500,bookmarks:2000,folderDepth:2,bytes:2*1024*1024} as const;
export class InvalidWorkspace extends Error{constructor(message:string){super(message);this.name='InvalidWorkspace';}}
const invalid=(message:string):never=>{throw new InvalidWorkspace(message);};
export function uuid(v:unknown):string{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v))return invalid('invalid id');return v;}
function record(v:unknown,keys:string[],optional:string[]=[]):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)&&!optional.includes(k))||keys.some(k=>!Object.hasOwn(v,k)))return invalid('unexpected fields');return v as Record<string,unknown>;}
function label(v:unknown){if(typeof v!=='string'||!v.trim()||v.length>160||/[\u0000-\u001f\u007f]/.test(v))return invalid('invalid label');return v.trim();}
function position(v:unknown){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>1000000)return invalid('invalid position');return v;}
function span(v:unknown,max:number){if(v===undefined||v===null)return undefined;if(typeof v!=='number'||!Number.isInteger(v)||v<1||v>max)return invalid('invalid tile size');return v;}
function tileSize(a:Record<string,unknown>):TileSize{const width=span(a.width,4),height=span(a.height,3);return {...(width!==undefined?{width}:{}),...(height!==undefined?{height}:{})};}
function rows(v:unknown,max:number):unknown[]{if(!Array.isArray(v)||v.length>max)return invalid('invalid collection size');return v;}
const nullableId=(v:unknown)=>v===null?null:uuid(v);
export function bookmarkUrl(v:unknown){if(typeof v!=='string'||v.length>2048||/[\u0000-\u0020\u007f]/.test(v))return invalid('invalid url');let u:URL;try{u=new URL(v);}catch{return invalid('invalid url');}if(!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password||u.href.length>2048)return invalid('unsafe url');return u.href;}
export function validateWorkspace(raw:unknown):Workspace{
 const o=record(raw,['boards','folders','bookmarks']);
 const boards=rows(o.boards,limits.boards).map(v=>{const a=record(v,['id','name','position'],['wallpaper']);const wallpaper=validateImage(a.wallpaper,'wallpaper');return {id:uuid(a.id),name:label(a.name),position:position(a.position),...(wallpaper?{wallpaper}:{})};});
 const folders=rows(o.folders,limits.folders).map(v=>{const a=record(v,['id','boardId','parentId','name','position'],['width','height']);return {id:uuid(a.id),boardId:uuid(a.boardId),parentId:nullableId(a.parentId),name:label(a.name),position:position(a.position),...tileSize(a)};});
 const bookmarks=rows(o.bookmarks,limits.bookmarks).map(v=>{const a=record(v,['id','boardId','folderId','title','url','position'],['icon','width','height']);const icon=validateImage(a.icon,'icon');return {id:uuid(a.id),boardId:uuid(a.boardId),folderId:nullableId(a.folderId),title:label(a.title),url:bookmarkUrl(a.url),position:position(a.position),...(icon?{icon}:{}),...tileSize(a)};});
 const all=[...boards,...folders,...bookmarks];if(new Set(all.map(x=>x.id)).size!==all.length)invalid('duplicate id');
 const bmap=new Set(boards.map(x=>x.id)),fmap=new Map(folders.map(x=>[x.id,x]));
 for(const f of folders){if(!bmap.has(f.boardId))invalid('missing board');let current:Folder|undefined=f;const seen=new Set<string>();while(current){if(seen.has(current.id)||seen.size>=limits.folderDepth)invalid('folder cycle or depth');seen.add(current.id);if(!current.parentId)break;const parent=fmap.get(current.parentId);if(!parent||parent.boardId!==f.boardId)invalid('invalid parent');current=parent;}}
 for(const b of bookmarks){if(!bmap.has(b.boardId)||(b.folderId!==null&&fmap.get(b.folderId)?.boardId!==b.boardId))invalid('invalid bookmark destination');}
 const order=(a:{position:number;id:string},b:{position:number;id:string})=>a.position-b.position||a.id.localeCompare(b.id);
 boards.sort(order);folders.sort(order);bookmarks.sort(order);
 const result={boards,folders,bookmarks};if(new TextEncoder().encode(JSON.stringify(result)).length>limits.bytes)invalid('snapshot too large');return result;
}
export function revision(v:unknown):number{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0||v>=Number.MAX_SAFE_INTEGER)return invalid('invalid revision');return v;}
export type WorkspaceMutation={operationId:string;baseRevision:number;workspace:Workspace};
export function validateMutation(raw:unknown):WorkspaceMutation{const o=record(raw,['operationId','baseRevision','workspace']);return {operationId:uuid(o.operationId),baseRevision:revision(o.baseRevision),workspace:validateWorkspace(o.workspace)};}
