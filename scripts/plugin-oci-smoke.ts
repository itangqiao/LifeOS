import assert from 'node:assert/strict';
import { runLocalOffline } from '../src/supervisor/oci-adapter.ts';
const image=process.argv[2];if(!image)throw Error('approved CI image reference required');
const manifest={apiVersion:1,id:'ci.offline',name:'OCI smoke',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[{kind:'process',key:'worker',retention:'runtime'}]};
const result=await runLocalOffline(manifest,{pluginId:manifest.id,version:manifest.version,image,profile:'offline-tool-v1'});
assert.equal(result.exitCode,0);assert.equal(result.cleaned,true);assert.match(result.stdout,/Hello from Docker/);
console.log('OCI real container smoke passed; run '+result.runId);
