import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enabledPluginApps,isPluginAppId,pluginAppHref,staticPluginHref,businessAppState,businessAppRecipes} from '../src/modules/plugin-apps.ts';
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

test('business setup guide distinguishes unknown, missing, disabled, blocked and enabled',()=>{const disabled={...status('network.diagnostics',false),desiredEnabled:false,blockedBy:[]};const blocked=status('family.graph',false);const ready=status('ai.intelligence',true);const unsupported=status('other.tool',true,'tool');const statuses=[disabled,blocked,ready,unsupported];const snap={plugins:statuses.map(s=>s.manifest),statuses,token:'fixture'};assert.equal(businessAppState(null,'ai.intelligence'),'unknown');assert.equal(businessAppState(snap,'missing.app'),'missing');assert.equal(businessAppState(snap,'network.diagnostics'),'disabled');assert.equal(businessAppState(snap,'family.graph'),'blocked');assert.equal(businessAppState(snap,'ai.intelligence'),'ready');assert.equal(businessAppState(snap,'other.tool'),'unsupported');assert.equal(businessAppRecipes.length,4);assert.equal(new Set(businessAppRecipes.map(r=>r.id)).size,4);const webdeck=businessAppRecipes.find(r=>r.id==='webdeck.bookmarks');assert.ok(webdeck);assert.match(webdeck.description,/LifeOS 原生/);assert.doesNotMatch(webdeck.description,/独立/);assert.match(webdeck.note,/LIFEOS_HTTPS_ORIGIN/);assert.doesNotMatch(webdeck.note,/LIFEOS_WEBDECK_ORIGIN/);});
