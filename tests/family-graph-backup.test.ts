import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {encodeFamily} from '../plugins/family-graph/src/archive.ts';
import {createBackup,restoreBackup,BACKUP_LIMIT} from '../plugins/family-graph/src/backup.ts';
const family=parseFamily({focus:'a',people:[{id:'a',name:'示例甲',sex:'male'},{id:'b',name:'示例乙',sex:'female',localTitle:'妈妈'}],links:[{from:'b',to:'a',kind:'parent'}]});
test('backup verifies and restores canonical family data and titles',()=>{
  const bytes=createBackup(family,'2026-01-01T00:00:00.000Z');
  const restored=restoreBackup(bytes);
  assert.deepEqual(encodeFamily(restored.family),encodeFamily(family));
  assert.equal(restored.createdAt,'2026-01-01T00:00:00.000Z');
});
test('backup rejects corrupt payload, checksum, unknown version, extra fields and oversize',()=>{
  const b=JSON.parse(createBackup(family).toString());
  for(const patch of [{sha256:'0'.repeat(64)},{archive:b.archive+'='},{version:2},{extra:true},{createdAt:'2026-02-30T00:00:00.000Z'}]) assert.throws(()=>restoreBackup(Buffer.from(JSON.stringify({...b,...patch}))));
  assert.throws(()=>restoreBackup(Buffer.alloc(BACKUP_LIMIT+1)));
});
