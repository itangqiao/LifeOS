import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../src/modules/catalog.ts';
import { createEngine, initialState, type State, type Action } from '../src/modules/engine.ts';
const e=createEngine(catalog);
const run=(s:State,id:string,action:Action,extra={})=>e.apply(s,{id,action,revision:s.revision,...extra});
const network=()=>run(initialState(),'network.trace','install');
test('安装子模块自动安装父模块及依赖',()=>{const s=network();assert.deepEqual(Object.keys(s.entries),['network','network.local','network.trace']);assert.equal(e.effective(s,'network.trace'),true);});
test('关闭父模块暂停子模块并保留原开关',()=>{let s=network();s=run(s,'network.local','disable');s=run(s,'network','disable');assert.equal(e.effective(s,'network.trace'),false);assert.equal(s.entries['network.trace'].desiredEnabled,true);s=run(s,'network','enable');assert.equal(e.effective(s,'network.trace'),false);s=run(s,'network.local','enable');assert.equal(e.effective(s,'network.trace'),true);});
test('父模块禁用时不能启用子模块',()=>{let s=network();s=run(s,'network','disable');assert.throws(()=>run(s,'network.trace','enable'),/父模块/);});
test('禁止卸载仍被依赖的模块',()=>{const s=network();assert.deepEqual(e.uninstallPlan(s,'network.local').blockers,['network.trace']);assert.throws(()=>run(s,'network.local','uninstall',{confirmed:true,data:'keep'}),/仍被依赖/);});
test('卸载必须确认数据选择',()=>{const s=network();assert.throws(()=>run(s,'network','uninstall'),/二次确认/);assert.throws(()=>run(s,'network','uninstall',{confirmed:true}),/二次确认/);});
test('父级卸载包含子模块且不影响其他模块',()=>{let s=run(network(),'intel.openai','install');const plan=e.uninstallPlan(s,'network');assert.deepEqual(plan.affected,['network.trace','network.local','network']);s=run(s,'network','uninstall',{confirmed:true,data:'keep'});assert.equal(e.installed(s,'network'),false);assert.equal(e.effective(s,'intel.openai'),true);assert.deepEqual(s.retained,plan.affected);assert.equal(s.audit.at(-1)?.data,'keep');});
test('彻底删除意向不保留登记记录',()=>{let s=network();s=run(s,'network','uninstall',{confirmed:true,data:'purge'});assert.deepEqual(s.entries,{});assert.deepEqual(s.retained,[]);assert.equal(s.audit.at(-1)?.data,'purge');});
test('重新登记消除保留标记',()=>{let s=run(network(),'network','uninstall',{confirmed:true,data:'keep'});s=run(s,'network.trace','install');assert.deepEqual(s.retained,[]);});
test('拒绝过期 revision 与未知模块',()=>{const s=network();assert.throws(()=>e.apply(s,{id:'network',action:'disable',revision:0}),/刷新/);assert.throws(()=>run(s,'unknown','install'),/未知/);});
test('循环依赖与重复 ID 在注册时拒绝',()=>{assert.throws(()=>createEngine([{...catalog[0],dependencies:[catalog[0].id]}]),/Circular/);assert.throws(()=>createEngine([catalog[0],catalog[0]]),/Duplicate/);});
test('状态变更不修改输入状态',()=>{const s=network();const old=structuredClone(s);run(s,'network','disable');assert.deepEqual(s,old);});

test('取消规划的模块不再出现在目录且不能新增登记，保留网络依赖',()=>{
 const ids=new Set(catalog.map(m=>m.id));
 for(const id of ['intel.google','assets']){assert.equal(ids.has(id),false);assert.throws(()=>run(initialState(),id,'install'),/未知模块/);}
 for(const m of catalog){if(m.parent)assert.ok(ids.has(m.parent));for(const d of m.dependencies)assert.ok(ids.has(d));}
 assert.deepEqual(e.requires('network.trace'),['network','network.local']);
 assert.deepEqual(e.requires('intel.openai'),['intel']);
});
test('调整规划目录不删除已有登记、保留标记与审计记录',()=>{
 const s:State={revision:7,entries:{'intel.google':{installed:true,desiredEnabled:true},assets:{installed:true,desiredEnabled:false}},retained:['intel.google','assets'],audit:[{at:'2026-12-10T00:00:00Z',action:'install',id:'intel.google',affected:['intel.google']}]};
 const old=structuredClone(s),n=run(s,'network.trace','install');
 for(const id of ['intel.google','assets'])assert.deepEqual(n.entries[id],old.entries[id]);
 assert.deepEqual(n.retained,old.retained);assert.deepEqual(n.audit.slice(0,old.audit.length),old.audit);assert.deepEqual(s,old);
});
