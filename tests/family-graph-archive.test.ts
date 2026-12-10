import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,stat,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseFamily,changeFocus,queryPair} from '../plugins/family-graph/src/model.ts';
import {decodeFamily,encodeFamily,applyEdits} from '../plugins/family-graph/src/archive.ts';
import {readPrivate,writePrivateNew} from '../plugins/family-graph/src/private-files.ts';
const raw={focus:'a',people:[{id:'a',name:'示例甲',sex:'male'},{id:'b',name:'示例乙',sex:'male',localTitle:'老汉儿'}],links:[{from:'b',to:'a',kind:'parent'}]};
test('legacy titles migrate to directional records and survive view round trips',()=>{
  const f=parseFamily(raw);
  assert.deepEqual(f.titles,[{from:'a',to:'b',title:'老汉儿'}]);
  const g=applyEdits(f,[{op:'set-title',from:'b',to:'a',title:'幺儿'}]);
  assert.equal(changeFocus(g,'b').people.find(p=>p.id==='a')!.localTitle,'幺儿');
  assert.equal(changeFocus(changeFocus(g,'b'),'a').people.find(p=>p.id==='b')!.localTitle,'老汉儿');
  const pair=queryPair(decodeFamily(encodeFamily(g)),'a','b',()=>['标准']);
  assert.equal(pair.forward.person.localTitle,'老汉儿');
  assert.equal(pair.reverse.person.localTitle,'幺儿');
  assert.throws(()=>parseFamily({...raw,titles:[{from:'a',to:'b',title:'conflict'}]}));
});
test('archive canonical round trip and unsupported versions',()=>{
  const f=parseFamily(raw),bytes=encodeFamily(f);
  assert.deepEqual(decodeFamily(bytes),f);
  assert.deepEqual(encodeFamily(decodeFamily(bytes)),bytes);
  assert.throws(()=>decodeFamily(Buffer.from(JSON.stringify({format:'lifeos.family',version:2,family:f}))));
  assert.throws(()=>decodeFamily(Buffer.alloc(128*1024+1)));
});
test('batch edits validate references and do not mutate input on failure',()=>{
  const f=parseFamily(raw);
  assert.throws(()=>applyEdits(f,[{op:'add-person',person:{id:'c',name:'丙',sex:'female'}},{op:'add-link',link:{from:'missing',to:'c',kind:'parent'}}]));
  assert.equal(f.people.length,2);
  assert.throws(()=>applyEdits(f,[{op:'remove-person',id:'b'}]));
  const g=applyEdits(f,[{op:'remove-link',from:'b',to:'a'},{op:'remove-title',from:'a',to:'b'},{op:'remove-person',id:'b'}]);
  assert.equal(g.people.length,1);
  assert.equal(f.people.length,2);
});
test('validated additions, updates and focus preserve directional titles',()=>{
  const f=applyEdits(parseFamily(raw),[{op:'add-person',person:{id:'c',name:'丙',sex:'female'}},{op:'add-link',link:{from:'c',to:'a',kind:'parent',parentType:'biological'}},{op:'update-person',person:{id:'c',name:'丙改',sex:'female',birthYear:1970}},{op:'set-title',from:'c',to:'a',title:'幺儿'},{op:'set-focus',id:'c'}]);
  assert.equal(f.focus,'c');
  assert.equal(f.people.find(p=>p.id==='a')!.localTitle,'幺儿');
  assert.equal(f.people.find(p=>p.id==='c')!.birthYear,1970);
  assert.throws(()=>applyEdits(f,[{op:'set-title',from:'c',to:'missing',title:'x'}]));
});
test('private file publication refuses overwrite and input symlinks',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'lifeos-family-'));
  try {
    const path=join(dir,'family.json'),bytes=encodeFamily(parseFamily(raw));
    await writePrivateNew(path,bytes);
    assert.deepEqual(await readPrivate(path),bytes);
    if(process.platform!=='win32')assert.equal((await stat(path)).mode&0o777,0o600);
    await assert.rejects(writePrivateNew(path,Buffer.from('replacement')));
    assert.deepEqual(await readFile(path),bytes);
    if(process.platform!=='win32'){const alias=join(dir,'alias');await symlink(path,alias);await assert.rejects(readPrivate(alias));}
  } finally {await rm(dir,{recursive:true,force:true});}
});
