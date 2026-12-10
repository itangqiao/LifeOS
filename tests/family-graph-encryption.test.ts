import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseFamily} from '../plugins/family-graph/src/model.ts';
import {encodeFamily} from '../plugins/family-graph/src/archive.ts';
import {encryptBackup,decryptBackup,ENCRYPTED_LIMIT} from '../plugins/family-graph/src/encrypted-backup.ts';
const family=parseFamily({focus:'a',people:[{id:'a',name:'虚构私有姓名',sex:'male'},{id:'b',name:'示例乙',sex:'female',localTitle:'妈妈'}],links:[{from:'b',to:'a',kind:'parent'}]});
const pass=Buffer.from('fictional test passphrase only');
test('authenticated backup round trip; random salt and nonce; no plain metadata',()=>{
  const a=encryptBackup(family,pass),b=encryptBackup(family,pass);
  assert.notDeepEqual(a,b);
  const x=JSON.parse(a.toString()),y=JSON.parse(b.toString());
  assert.notEqual(x.salt,y.salt);assert.notEqual(x.iv,y.iv);
  assert.equal(x.createdAt,undefined);
  assert.ok(!a.toString().includes('虚构私有姓名'));
  assert.deepEqual(encodeFamily(decryptBackup(a,pass).family),encodeFamily(family));
});
test('wrong password and tampered ciphertext or tag fail authentication',()=>{
  const a=encryptBackup(family,pass),x=JSON.parse(a.toString());
  assert.throws(()=>decryptBackup(a,Buffer.from('wrong fictional passphrase')));
  for(const field of ['ciphertext','tag']) {
    const bytes=Buffer.from(x[field],'base64');bytes[0]^=1;
    assert.throws(()=>decryptBackup(Buffer.from(JSON.stringify({...x,[field]:bytes.toString('base64')})),pass));
  }
});
test('reject unsupported KDF, malformed metadata, short password, oversized input',()=>{
  const x=JSON.parse(encryptBackup(family,pass).toString());
  for(const patch of [{kdf:'scrypt-n999999999'},{version:2},{iv:'AAAA'},{extra:true}]) assert.throws(()=>decryptBackup(Buffer.from(JSON.stringify({...x,...patch})),pass));
  assert.throws(()=>encryptBackup(family,Buffer.from('short')));
  assert.throws(()=>decryptBackup(Buffer.alloc(ENCRYPTED_LIMIT+1),pass));
});
