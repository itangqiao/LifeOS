import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enabledPluginApps,isPluginAppId,pluginAppHref,staticPluginHref} from '../src/modules/plugin-apps.ts';
import type {ActivationSnapshot,PluginStatus} from '../src/supervisor/filesystem.ts';
function status(id:string,effective:boolean,kind:'native'|'tool'='native',ui=true):PluginStatus{return {manifest:{apiVersion:1,id,name:id,version:'1.0.0',kind,dependencies:[],entrypoints:ui?{ui:'dist/index.html'}:{},capabilities:[],resources:[]},desiredEnabled:true,effective,blockedBy:effective?[]:['parent']};}
test('only actual effective native UI plugins appear in app navigation',()=>{
 const statuses=[status('ai.intelligence',true),status('network.diagnostics',false),status('managed.fixture',true,'tool'),status('demo.empty',true,'native',false)];
 const snapshot:ActivationSnapshot={plugins:statuses.map(s=>s.manifest),statuses,token:'fixture'};
 assert.deepEqual(enabledPluginApps(snapshot).map(s=>s.manifest.id),['ai.intelligence']);assert.deepEqual(enabledPluginApps(null),[]);
});
test('app paths are fixed local routes and reject arbitrary URLs and path segments',()=>{
 assert.equal(pluginAppHref('family.graph'),'/apps/family.graph');assert.equal(staticPluginHref('family.graph'),'http://127.0.0.1:3001/view/family.graph');
 for(const id of ['../x','https://example.com','a/b','a%2fb','a..b','a'.repeat(97)]){assert.equal(isPluginAppId(id),false);assert.throws(()=>pluginAppHref(id));assert.throws(()=>staticPluginHref(id));}
});
