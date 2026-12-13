import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {builtinPipe,probeBuiltin} from '../../../src/supervisor/builtin-pipe.mjs';
import {packReadingRelease} from './release.mjs';

test('only host-issued builtins can use the offline pipe',async t=>{
  const root=await realpath(await mkdtemp(join(tmpdir(),'builtin-host-')));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dist=join(root,'dist');
  assert.equal(await packReadingRelease(dist),builtinPipe.digest);
  assert.ok(Object.isFrozen(builtinPipe));
  for (const fields of [{},{id:'unsupported'},{version:'9.0.0'},{entry:'other.mjs'},
                        {protocol:'other'},{capabilities:['events.publish']},{origin:'upload'}])
    await assert.rejects(probeBuiltin({...builtinPipe,...fields},root),/host catalog/);
  const probe=await probeBuiltin(builtinPipe,root);
  assert.equal(probe.id,builtinPipe.id);
  assert.notEqual(probe.pid,process.pid);
  await writeFile(join(dist,'worker.mjs'),'// changed');
  await assert.rejects(probeBuiltin(builtinPipe,root),/integrity|encoding/);
  await writeFile(join(dist,'release.json'),'{}');
  await assert.rejects(probeBuiltin(builtinPipe,root),/untrusted release/);
});
