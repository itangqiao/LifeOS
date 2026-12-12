import test from 'node:test';
import assert from 'node:assert/strict';
import {lifecycleRows} from '../src/modules/plugin-lifecycle.ts';
import type {CatalogEntry,CatalogSnapshot} from '../src/supervisor/catalog-impact.ts';
import type {ActivationSnapshot} from '../src/supervisor/filesystem.ts';
const catalog=(entries:CatalogEntry[]):CatalogSnapshot=>({entries,checkedAt:'2026-12-12T00:00:00Z',managedLocked:false,approvalLocked:false});
const entry:CatalogEntry={id:'managed.fixture',name:'fixture',version:'1.0.0',kind:'tool',source:'managed',dependencies:[],children:[],dependents:[],desiredEnabled:false,eligibility:'blocked',businessResources:0};
const empty={plugins:[],statuses:[],token:'fixture'} as ActivationSnapshot;
test('lifecycle separates known discovery from installed and unavailable observations',()=>{
 const rows=lifecycleRows(catalog([entry]),empty);
 assert.equal(rows.find(x=>x.id==='webdeck.bookmarks')?.activation,'missing');
 assert.equal(rows.find(x=>x.id===entry.id)?.activation,'disabled');
 assert.equal(lifecycleRows(null,null).find(x=>x.id==='webdeck.bookmarks')?.activation,'unknown');
 assert.equal(lifecycleRows(catalog([{...entry,desiredEnabled:true,eligibility:'eligible'}]),empty).find(x=>x.id===entry.id)?.activation,'eligible');
 assert.equal(lifecycleRows(catalog([{...entry,source:'static',staticEffective:true,desiredEnabled:true}]),empty).find(x=>x.id===entry.id)?.activation,'unknown');
});
