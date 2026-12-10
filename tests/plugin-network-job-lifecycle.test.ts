import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historyFixtures,renderHistory,renderHistoryDetail } from '../plugins/network-diagnostics/prototype/history.ts';
test('all four fixed history fixtures validate and keep lifecycle actions unauthorized',()=>{
 const rows=historyFixtures();assert.equal(rows.length,4);
 for(const row of rows){assert.equal(row.lifecycle.terminalConfirmed,false);assert.equal(row.lifecycle.cancel.executionAllowed,false);assert.equal(row.lifecycle.disable.executionAllowed,false);assert.equal(row.lifecycle.remove.executionAllowed,false);}
 const running=rows.find(r=>r.id==='fixture-running')!;
 assert.equal(running.lifecycle.cancel.candidate,true);assert.equal(running.lifecycle.disable.candidate,false);
 const cancelled=rows.find(r=>r.id==='fixture-cancelled')!;
 assert.equal(cancelled.lifecycle.receipt.stages[0].state,'interrupted');assert.equal(cancelled.lifecycle.cancel.candidate,false);
 assert.equal(cancelled.lifecycle.remove.candidate,true);assert.equal(cancelled.lifecycle.terminalConfirmed,false);
});
test('history filters, detail and explicit fixture source render without enabled mutation controls',()=>{
 const all=renderHistory();assert.match(all,/fixture-running/);assert.match(all,/fixture-completed/);
 const only=renderHistory('failed');assert.match(only,/fixture-failed/);assert.doesNotMatch(only,/fixture-running/);
 const detail=renderHistoryDetail('fixture-cancelled')!;assert.match(detail,/中断/);assert.match(detail,/样例收据不构成实际停止证明/);
 for(const label of ['取消任务','停用调度','卸载插件'])assert.ok(detail.includes('<button disabled>'+label+'</button>'));
 assert.equal(renderHistoryDetail('../private'),null);
});
