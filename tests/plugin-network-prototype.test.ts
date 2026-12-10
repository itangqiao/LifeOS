import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeDraft,renderPrototype } from '../plugins/network-diagnostics/prototype/page.ts';
import { defaultDraft } from '../plugins/network-diagnostics/src/job-editor.ts';
const fields='profile=home&samples=3&httpPort=7890&socksPort=7891&traceTool=mtr&traceFamily=4&traceTarget=1.1.1.1&intervalMinutes=30';
test('prototype form decodes explicit choices and rejects unknown, duplicate and forged options',()=>{
 assert.deepEqual(decodeDraft(fields),defaultDraft());
 assert.equal(decodeDraft(fields+'&httpEnabled=on').httpEnabled,true);
 for(const body of [fields+'&profile=other',fields+'&grant=yes',fields+'&egress=true',fields.replace('traceTool=mtr','traceTool=sh')])assert.throws(()=>decodeDraft(body));
});
test('prototype escapes configuration and keeps actual execution disabled',()=>{
 const page=renderPrototype({...defaultDraft(),profile:'<script>bad</script>'});
 assert.match(page,/&lt;script&gt;bad/);assert.doesNotMatch(page,/<script>/);
 assert.match(page,/<button disabled>执行诊断<\/button>/);assert.match(page,/配置存在错误/);
});
