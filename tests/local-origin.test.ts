import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLocalMutationOrigin as allowed } from '../src/server/http/local-origin.ts';
test('accepts same-origin loopback requests',()=>{
  assert.equal(allowed('http://127.0.0.1:3000','127.0.0.1:3000'),true);
  assert.equal(allowed('http://localhost:3000','localhost:3000'),true);
  assert.equal(allowed('http://[::1]:3000','[::1]:3000'),true);
});
test('rejects mismatched host and port',()=>{
  assert.equal(allowed('http://localhost:3000','127.0.0.1:3000'),false);
  assert.equal(allowed('http://127.0.0.1:3001','127.0.0.1:3000'),false);
});
test('rejects missing, foreign and malformed origins',()=>{
  for(const origin of [null,'null','https://example.com','http://127.0.0.1.evil.test:3000','http://127.0.0.1:3000/path','http://user@127.0.0.1:3000','bad']){
    assert.equal(allowed(origin,'127.0.0.1:3000'),false);
  }
  assert.equal(allowed('http://evil.test','evil.test'),false);
  assert.equal(allowed('http://localhost:3000',null),false);
});
