import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOfflineRuntime } from '../src/supervisor/runtime-policy.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
const m:PluginManifest={apiVersion:1,id:'demo.worker',name:'Offline worker',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker.js'},capabilities:[],resources:[{kind:'process',key:'worker',retention:'runtime'}]};
const approved={pluginId:m.id,version:m.version,profile:'offline-tool-v1',image:'ghcr.io/example/worker@sha256:'+'a'.repeat(64)};
test('offline plan uses fixed restrictive arguments and pinned image',()=>{
 const p=planOfflineRuntime(m,approved);
 assert.equal(p.args[0],'run');assert.equal(p.args.at(-1),approved.image);
 for(const flag of ['--pull=never','--network=none','--ipc=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=65532:65532','--pids-limit=64','--memory=128m','--memory-swap=128m','--cpus=0.5'])assert.ok(p.args.includes(flag),flag);
 assert.equal(p.args.some(a=>/^(-v|-p|--volume|--mount|--publish|--privileged|--env|--device)(=|$)/.test(a)),false);
 assert.ok(Object.isFrozen(p.args));assert.match(p.containerName,/^lifeos-offline-[a-f0-9]{32}$/);
});
test('approval must bind exact plugin and version; manifest cannot grant itself approval',()=>{
 for(const approval of [null,{...approved,pluginId:'demo.other'},{...approved,version:'0.2.0'},{...approved,profile:'unrestricted'},{...approved,args:['--privileged']}])assert.throws(()=>planOfflineRuntime(m,approval),/approval/);
});
test('image references reject tags, flags, shell fragments, invalid digest and URLs',()=>{
 for(const image of ['worker:latest','--privileged','https://ghcr.io/a/b@sha256:'+'a'.repeat(64),'ghcr.io/a/b@sha256:abc','ghcr.io/a/b@sha256:'+'a'.repeat(64)+';id','ghcr.io/a/b@sha256:'+'a'.repeat(64)+'\n'])assert.throws(()=>planOfflineRuntime(m,{...approved,image}),/digest-pinned/);
});
test('offline profile refuses UI, capability grants, business resources and non-runtime plugin kinds',()=>{
 for(const manifest of [{...m,entrypoints:{...m.entrypoints,ui:'dist/index.html'}},{...m,capabilities:['tasks.submit']},{...m,resources:[{kind:'database',key:'notes',retention:'business'}]},{...m,resources:[{kind:'file',key:'data',retention:'business'}]},{...m,kind:'native'}])assert.throws(()=>planOfflineRuntime(manifest,approved));
});
test('container identity is deterministic per plugin and distinct across plugin IDs',()=>{
 assert.equal(planOfflineRuntime(m,approved).containerName,planOfflineRuntime(m,approved).containerName);
 const other={...m,id:'demo.other'};
 assert.notEqual(planOfflineRuntime(m,approved).containerName,planOfflineRuntime(other,{...approved,pluginId:other.id}).containerName);
});
