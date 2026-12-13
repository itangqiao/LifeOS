import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultLayout,LAYOUT_KEY,nearestWidth,parseLayout,readLayout,writeLayout} from '../ui/layout.ts';

test('reading layout preferences retain only supported widths and booleans',()=>{
 const layout={leftWidth:352,rightWidth:256,leftCollapsed:true,rightCollapsed:false};
 assert.deepEqual(parseLayout(JSON.stringify({...layout,token:'not a preference'})),layout);
 assert.deepEqual(parseLayout('{"leftWidth":9999,"rightWidth":"320","leftCollapsed":"true","rightCollapsed":1}'),defaultLayout);
 for(const input of [null,'null','[]','{','x'.repeat(513)])assert.deepEqual(parseLayout(input),defaultLayout);
});
test('reading pane resizing snaps to bounded CSS widths',()=>{
 assert.equal(nearestWidth('left',-1),224);
 assert.equal(nearestWidth('left',999),352);
 assert.equal(nearestWidth('right',302),288);
 assert.equal(nearestWidth('right',Infinity),320);
 assert.equal(nearestWidth('right',384),384);
});
test('reading layout persists independently and storage denial preserves defaults',()=>{
 const map=new Map<string,string>();
 const store={getItem:(key:string)=>map.get(key)??null,setItem:(key:string,value:string)=>{map.set(key,value);}};
 const value={...defaultLayout,rightCollapsed:true,leftWidth:288};
 writeLayout(store,value);
 assert.deepEqual(readLayout(store),value);
 assert.deepEqual([...map.keys()],[LAYOUT_KEY]);
 assert.deepEqual(readLayout({getItem(){throw Error('denied');}}),defaultLayout);
 assert.doesNotThrow(()=>writeLayout({setItem(){throw Error('denied');}},value));
});
