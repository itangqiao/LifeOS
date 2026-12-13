import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,readdir,realpath,rename,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {stageLegacyUi,verifyLegacyInstallation} from '../src/builtin-ui/legacy-trust.ts';
import {policy} from '../src/builtin-ui/policy.ts';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {readingPackage} from '../src/supervisor/builtin-registration.ts';

test('legacy UI bootstrap requires the enabled original receipt, marker, worker and missing UI',async t=>{
 const root=await realpath(await mkdtemp(join(tmpdir(),'legacy-trust-')));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const key=createHash('sha256').update(policy.id).digest('hex');
 async function seed(upload){
  const home=join(root,upload?'upload':'native');
  const store=new FilesystemSupervisor(home);
  const {id,token,sha256}=await store.readingBuiltinDetails();
  if(upload)await store.install((await readingPackage()).bytes,token);
  else await store.installBuiltinReading(token,sha256);
  await store.setEnabled(id,true,(await store.status()).token);
  const [{revision}]=await store.catalogWriteRecords();
  return {installed:join(home,'installed',key),revision};
 }
 const {installed,revision}=await seed(false);
 const upload=await seed(true);
 const stage=await mkdtemp(join(root,'stage-'));
 await assert.rejects(stageLegacyUi(upload.installed,upload.revision,stage));
 await assert.rejects(stageLegacyUi(installed,revision,stage),/Existing UI/);
 // Move aside the fixture's new UI only, leaving the real receipt and worker intact.
 await rename(join(installed,'ui'),join(root,'prior-ui'));
 await assert.rejects(stageLegacyUi(installed,revision.split(':')[0]+':'+randomUUID(),stage));
 await symlink('missing',join(installed,'ui'));
 await assert.rejects(stageLegacyUi(installed,revision,stage),/Existing UI/);
 await rm(join(installed,'ui'));
 for(const name of ['receipt.json','payload/dist/index.html','runtime/registration.json','runtime/dist/worker.mjs']){
  const file=join(installed,name),copy=join(root,'original');
  await rename(file,copy);
  await symlink(copy,file);
  await assert.rejects(stageLegacyUi(installed,revision,stage));
  await rm(file);
  const bytes=await readFile(copy);
  bytes[0]^=1;
  await writeFile(file,bytes,{flag:'wx',mode:0o600});
  await assert.rejects(stageLegacyUi(installed,revision,stage));
  await rename(copy,file);
 }
 assert.deepEqual(await readdir(stage),[]);
 const receipt=await readFile(join(installed,'receipt.json'));
 await stageLegacyUi(installed,revision,stage);
 assert.deepEqual((await readdir(join(stage,'ui'))).sort(),['ui.css','ui.js']);
 for(const asset of [policy.style,policy.script]){
  const bytes=await readFile(join(stage,'ui',asset.name));
  assert.equal('sha384-'+createHash('sha384').update(bytes).digest('base64'),asset.integrity);
 }
 assert.deepEqual(await readFile(join(installed,'receipt.json')),receipt);
 await verifyLegacyInstallation(installed,revision);
 assert.ok(!(await readdir(installed)).includes('ui'));
});
