import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp,realpath,rm,symlink,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import test from 'node:test';
import {packReadingRelease,verifyReadingRelease} from './release.mjs';

const run=promisify(execFile);

test('first-party offline release has deterministic contents and starts a separate Node process',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'reading-runtime-release-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const a=join(root,'a'),b=join(root,'b');
 const digest=await packReadingRelease(a);
 assert.equal(await packReadingRelease(b),digest);
 await assert.rejects(packReadingRelease(a),{code:'EEXIST'});
 const entry=await verifyReadingRelease(a,digest);
 const runProbe=await run(process.execPath,['--experimental-strip-types',entry,'--probe'],{cwd:root,env:{},timeout:10000,maxBuffer:4096});
 const probe=JSON.parse(runProbe.stdout);
 assert.equal(probe.id,'knowledge.reading');
 assert.equal(probe.protocol,'lifeos.knowledge.reading.transcribe.v1');
 assert.ok(Number.isSafeInteger(probe.pid)&&probe.pid>0&&probe.pid!==process.pid);
 await assert.rejects(run(process.execPath,['--experimental-strip-types',entry,'--transcribe','../input.wav'],{cwd:root,env:{},timeout:10000,maxBuffer:4096}),
  e=>e.code===1&&JSON.parse(e.stdout).kind==='failed');
 await assert.rejects(verifyReadingRelease(a,'0'.repeat(64)),/untrusted release manifest digest/);
 const unexpected=join(a,'unexpected.js');
 await writeFile(unexpected,'not executable',{mode:0o600});
 await assert.rejects(verifyReadingRelease(a,digest),/unexpected release contents/);
 await unlink(unexpected);
 await writeFile(entry,'// modified release');
 await assert.rejects(verifyReadingRelease(a,digest),/release file digest mismatch/);
 await unlink(entry);
 await symlink(join(b,'worker.mjs'),entry);
 await assert.rejects(verifyReadingRelease(a,digest),{code:'ELOOP'});
});
