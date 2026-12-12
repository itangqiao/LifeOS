import test from 'node:test';import assert from 'node:assert/strict';
import {webdeckEnabled,webdeckOrigin} from '../src/modules/webdeck-entry.ts';
import type {ActivationSnapshot} from '../src/supervisor/filesystem.ts';
const snapshot:ActivationSnapshot={token:'fixture',plugins:[],statuses:[{effective:true,desiredEnabled:true,blockedBy:[],manifest:{apiVersion:1,id:'webdeck.bookmarks',name:'网页收藏',version:'0.1.0',kind:'native',dependencies:[],entrypoints:{ui:'dist/index.html'},capabilities:[],resources:[]}}]};
test('WebDeck entry is enabled only for actual compatible installed registration',()=>{assert.equal(webdeckEnabled(snapshot),true);assert.equal(webdeckEnabled(null),false);assert.equal(webdeckEnabled({...snapshot,statuses:[{...snapshot.statuses[0],effective:false}]}),false);assert.equal(webdeckEnabled({...snapshot,statuses:[{...snapshot.statuses[0],manifest:{...snapshot.statuses[0].manifest,version:'9.9.9'}}]}),false);});
test('only configured HTTPS origins without path or credentials',()=>{assert.equal(webdeckOrigin('https://127.0.0.1:3443/'),'https://127.0.0.1:3443');for(const v of [undefined,'http://127.0.0.1','javascript:alert(1)','https://u:p@example.invalid','https://example.invalid/path','https://example.invalid/?x=1'])assert.equal(webdeckOrigin(v),null);});

