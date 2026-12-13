import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readdir,realpath,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import './prepare.mjs';
import {readingPackage} from '../../../src/supervisor/builtin-registration.ts';
import {builtinPipe,probeBuiltin,stageReadingRuntime} from '../../../src/supervisor/builtin-pipe.mjs';
import {packBundle,verifyBundle} from './bundle.mjs';

test('reviewed marker and runtime travel together; installed worker boots without export or checkout',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'reading-bundle-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const bundle=join(root,'export'),installed=join(root,'installed');
 const core=await packBundle(bundle),full=await readingPackage();
 assert.deepEqual(core.bytes,full.bytes);
 assert.equal(core.sha256,'01707625b93912ff4a0146e313b11be4532bd43587fe83a57a61c0dbf09e45f1');
 assert.notEqual(core.sha256,full.sha256);
 await assert.rejects(packBundle(bundle),{code:'EEXIST'});
 await verifyBundle(bundle);
 await stageReadingRuntime(installed,randomUUID(),join(bundle,'runtime'));
 await rm(bundle,{recursive:true});
 assert.deepEqual(await readdir(root),['installed']);
 const probe=await probeBuiltin(builtinPipe,installed);
 assert.equal(probe.id,builtinPipe.id);
 assert.notEqual(probe.pid,process.pid);
});

test('bundle readback rejects changed marker and worker without executing either',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'reading-bundle-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const bundle=join(root,'export');
 const {bytes}=await packBundle(bundle);
 await writeFile(join(bundle,'marker.lifeos-plugin'),Buffer.concat([bytes,Buffer.from(' ')]));
 await assert.rejects(verifyBundle(bundle),/unreviewed bundle/);
 await writeFile(join(bundle,'marker.lifeos-plugin'),bytes);
 await writeFile(join(bundle,'runtime','worker.mjs'),'// changed');
 await assert.rejects(verifyBundle(bundle),/release file digest mismatch/);
});

test('shipped intake installs from a host-only image and rejects altered or shifted bundles',async t=>{
 const {copyFile,cp,mkdir,rename,symlink}=await import('node:fs/promises');
 const {execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const {fileURLToPath}=await import('node:url');
 const run=promisify(execFile);
 const root=await realpath(await mkdtemp(join(tmpdir(),'reading-image-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 for(const dir of ['src/supervisor','src/builtin-ui','packages/plugin-sdk/src']){
  await cp(new URL('../../../'+dir,import.meta.url),join(root,dir),{recursive:true});
 }
 for(const file of ['src/modules/plugin-apps.ts','src/modules/webdeck-entry.ts','src/server/http/local-origin.ts']){
  await mkdir(join(root,file,'..'),{mode:0o700,recursive:true});
  await copyFile(new URL('../../../'+file,import.meta.url),join(root,file));
 }
 const parent=join(root,'dist','builtins','knowledge.reading'),core=join(parent,'core');
 await mkdir(parent,{mode:0o700,recursive:true});
 const build=fileURLToPath(new URL('./bundle.mjs',import.meta.url));
 const options={cwd:root,env:{NODE_ENV:'production'},timeout:10000,maxBuffer:4096};
 const {stdout}=await run(process.execPath,[build,'pack',core],options);
 assert.equal(stdout.trim(),(await verifyBundle(core)).sha256);
 const fixture=join(root,'check.mjs');
 await copyFile(new URL('./shipped.fixture.mjs',import.meta.url),fixture);
 const check=mode=>run(process.execPath,[fixture,mode],options);
 await check('reject');
 const ui=join(parent,'ui');
 await cp('dist/builtins/knowledge.reading/ui',ui,{recursive:true});
 await check('install');
 const script=join(ui,'ui.js');
 await rename(script,script+'.good');
 await writeFile(script,'// invalid');
 await check('reject');
 await rename(script+'.good',script);
 await rename(core,join(parent,'moved'));
 await check('reject');
 await symlink('moved',core);
 await check('reject');
 await rm(core);
 await rename(join(parent,'moved'),core);
 await writeFile(join(core,'runtime','worker.mjs'),'// replaced');
 await check('reject');
 // Even the explicit build action must not overwrite an invalid release.
 const prepare=fileURLToPath(new URL('./prepare.mjs',import.meta.url));
 await assert.rejects(run(process.execPath,[prepare],options),error=>
   error.code===1&&error.stderr.includes('release file digest mismatch'));
 await check('reject');
 await rm(join(root,'dist'),{recursive:true});
 await check('existing');
});
