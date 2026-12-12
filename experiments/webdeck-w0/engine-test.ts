import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {beginGridTransaction,previewGridMove,previewGridResize,commitGridTransaction,cancelGridTransaction,validateGridState} from './upstream/homarr/engine';
const state={grids:[{id:'root',columnCount:4,placements:[{id:'folder',x:0,y:0,w:1,h:1,type:'section'},{id:'link',x:1,y:0,w:1,h:1,type:'item'}]},{id:'nested',columnCount:4,parentGridId:'root',ownerPlacementId:'folder',placements:[]}]};
validateGridState(state);const tx=beginGridTransaction(state,{activeId:'link'});
const moved=previewGridMove(tx,{targetGridId:'nested',x:0,y:0});assert.ok(moved.accepted);if(!moved.accepted)throw Error('move rejected');
assert.equal(commitGridTransaction(moved.transaction).grids[1].placements[0].id,'link');assert.deepEqual(cancelGridTransaction(moved.transaction),state);
const cycle=previewGridMove(beginGridTransaction(state,{activeId:'folder'}),{targetGridId:'nested',x:1,y:0});assert.ok(!cycle.accepted);
const resized=previewGridResize(tx,{direction:'e',deltaColumns:1,deltaRows:0});assert.ok(resized.accepted);if(!resized.accepted)throw Error('resize rejected');assert.equal(commitGridTransaction(resized.transaction).grids[0].placements.find(x=>x.id==='link')?.w,2);
for(const count of [200,1000]){const placements=Array.from({length:count},(_,i)=>({id:String(i),x:i%10,y:Math.floor(i/10),w:1,h:1}));const s={grids:[{id:'root',columnCount:10,placements}]};const durations=[];for(let i=0;i<20;i++){const t=performance.now();const tx=beginGridTransaction(s,{activeId:'0'});const p=previewGridMove(tx,{targetGridId:'root',x:1,y:0});assert.ok(p.accepted);durations.push(performance.now()-t);}durations.sort((a,b)=>a-b);console.log(JSON.stringify({homarrEngineItems:count,p50ms:durations[9],p95ms:durations[18]}));}
console.log('Exact Homarr engine cross-grid, cancellation, cycle guard and resize passed');
