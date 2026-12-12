import test from 'node:test';
import assert from 'node:assert/strict';
import {tiles,putBoard,putFolder,putBookmark,removeItem,reorderTiles,moveTile,resizeTile} from '../plugins/webdeck/core/desktop.ts';
import type {Workspace} from '../plugins/webdeck/core/model.ts';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function sample(){let w:Workspace={boards:[],folders:[],bookmarks:[]};w=putBoard(w,{id:id(1),name:'Home',position:0});w=putFolder(w,{id:id(2),boardId:id(1),parentId:null,name:'Work',position:0});w=putBookmark(w,{id:id(3),boardId:id(1),folderId:null,title:'Site',url:'https://example.invalid',position:1});return w;}
test('WebDeck desktop uses upstream engine to reorder mixed tiles',()=>{const w=sample();const r=reorderTiles(w,id(1),null,id(2),id(3));assert.deepEqual(tiles(r,id(1),null).map(t=>t.value.id),[id(3),id(2)]);assert.deepEqual(tiles(w,id(1),null).map(t=>t.value.id),[id(2),id(3)]);});
test('WebDeck desktop refuses nonempty deletion and supports nested moves',()=>{let w=sample();assert.throws(()=>removeItem(w,'board',id(1)));w=putBookmark(w,{...w.bookmarks[0],folderId:id(2),position:0});assert.throws(()=>removeItem(w,'folder',id(2)));w=removeItem(w,'bookmark',id(3));w=removeItem(w,'folder',id(2));w=removeItem(w,'board',id(1));assert.deepEqual(w,{boards:[],folders:[],bookmarks:[]});});

test('WebDeck moves cards into a folder and back, preserving identity and size',()=>{let w=sample();w=resizeTile(w,id(1),null,id(3),3,2);const original=w.bookmarks[0];w=moveTile(w,id(1),null,id(3),id(2));assert.equal(w.bookmarks[0].folderId,id(2));assert.equal(w.bookmarks[0].width,3);w=moveTile(w,id(1),id(2),id(3),null);assert.equal(w.bookmarks[0].id,original.id);assert.equal(w.bookmarks[0].height,2);assert.throws(()=>resizeTile(w,id(1),null,id(3),5,2));assert.throws(()=>moveTile(w,id(1),null,id(2),id(2)));});
