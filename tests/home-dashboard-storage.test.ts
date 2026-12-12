import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyDashboard} from '../src/features/home/model/dashboard.ts';
import {commitDashboard,readDashboardSnapshot} from '../src/features/home/model/dashboard-storage.ts';
function fixture(initial:string|null=null){let raw=initial,writes=0;return {getItem:()=>raw,setItem:(_key:string,value:string)=>{raw=value;writes++;},writes:()=>writes};}
const task={id:'fixture',text:'保留待办',day:'2026-12-13',done:false};
test('stale tab cannot overwrite another tab; explicit retry retains both records',()=>{
 const store=fixture(),a=readDashboardSnapshot(store),b=readDashboardSnapshot(store);
 const saved=commitDashboard(store,a.raw,data=>({...data,tasks:[task]}));assert.equal(saved.kind,'saved');
 const before=store.getItem(),conflict=commitDashboard(store,b.raw,data=>({...data,note:'draft'}));
 assert.equal(conflict.kind,'conflict');assert.equal(store.getItem(),before);assert.equal(store.writes(),1);
 assert.deepEqual(conflict.data.tasks,[task]);
 const retry=commitDashboard(store,conflict.raw,data=>({...data,note:'draft'}));
 assert.equal(retry.kind,'saved');assert.deepEqual(retry.data.tasks,[task]);assert.equal(retry.data.note,'draft');
});
test('queued same-tab updates use the committed snapshot and preserve other fields',()=>{
 const store=fixture(JSON.stringify({...emptyDashboard,note:'old'}));
 const first=commitDashboard(store,readDashboardSnapshot(store).raw,data=>({...data,note:'new'}));
 const second=commitDashboard(store,first.raw,data=>({...data,tasks:[task]}));
 assert.equal(second.kind,'saved');assert.equal(second.data.note,'new');assert.deepEqual(second.data.tasks,[task]);
});
test('invalid existing data and invalid proposed data remain unchanged',()=>{
 const malformed=fixture('{invalid');assert.throws(()=>commitDashboard(malformed,null,data=>data));assert.equal(malformed.getItem(),'{invalid');assert.equal(malformed.writes(),0);
 const store=fixture();assert.throws(()=>commitDashboard(store,null,data=>({...data,note:'x'.repeat(4001)})));assert.equal(store.getItem(),null);assert.equal(store.writes(),0);
});
test('rejected mutation and failed storage write preserve original bytes',()=>{
 const raw=JSON.stringify(emptyDashboard),store=fixture(raw);assert.equal(commitDashboard(store,raw,()=>null).kind,'rejected');assert.equal(store.writes(),0);
 const denied={getItem:()=>raw,setItem:()=>{throw Error('quota');}};assert.throws(()=>commitDashboard(denied,raw,data=>({...data,note:'draft'})),/quota/);assert.equal(denied.getItem(),raw);
});
