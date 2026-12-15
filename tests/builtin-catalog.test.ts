import '../scripts/prepare-builtins.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {FilesystemSupervisor,ReadingRuntimeUnavailable} from '../src/supervisor/filesystem.ts';
import {applyBuiltin,builtinCatalog,previewBuiltin} from '../src/supervisor/builtin-catalog.ts';
import {readBuiltinCatalog} from '../src/features/plugin-management/model/builtin-catalog.ts';
import {readingPackage} from '../src/supervisor/builtin-registration.ts';

async function isolated(t:import('node:test').TestContext){
  const root=await mkdtemp(join(tmpdir(),'lifeos-builtin-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return new FilesystemSupervisor(join(root,'store'));
}

test('built-in previews share the activation snapshot; only pinned adapters can install or change versions',async t=>{
  const store=await isolated(t);
  const {entries,token}=await builtinCatalog(store);
  assert.deepEqual(entries.filter(e=>e.mode==='trusted-local-package').map(e=>e.id).sort(),['knowledge.reading','webdeck.bookmarks']);
  const reading=await previewBuiltin(store,'knowledge-reading');
  const webdeck=await previewBuiltin(store,'webdeck');
  assert.equal(reading.token,token);
  assert.equal(webdeck.token,token);
  const input={id:reading.id,token,sha256:reading.sha256};
  await assert.rejects(previewBuiltin(store,'unknown'),{status:400});
  await assert.rejects(applyBuiltin(store,'builtin-install',{...input,id:'family.graph'}),{status:400});
  await assert.rejects(applyBuiltin(store,'builtin-install',{...input,path:'other'}),{status:400});
  await assert.rejects(applyBuiltin(store,'builtin-rollback',input),{status:400});
  await assert.rejects(applyBuiltin(store,'builtin-upgrade',input),{status:400});
  await assert.rejects(applyBuiltin(store,'builtin-install',{...input,sha256:webdeck.sha256}),/stale activation state/);
  await assert.rejects(applyBuiltin(store,'builtin-install',{...input,id:webdeck.id}),{status:409});
  await applyBuiltin(store,'builtin-install',input);
  const stale={id:webdeck.id,token,sha256:webdeck.sha256};
  await assert.rejects(applyBuiltin(store,'builtin-install',stale),/stale activation state/);
  await applyBuiltin(store,'builtin-install',{...stale,token:(await store.status()).token});
  const current=await previewBuiltin(store,'webdeck');
  assert.ok('rollbackSha256' in current&&typeof current.rollbackSha256==='string');
  await applyBuiltin(store,'builtin-rollback',{...stale,token:current.token,sha256:current.rollbackSha256});
  const previous=await previewBuiltin(store,'webdeck');
  assert.equal(previous.installedVersion,'0.1.0');
  const upgrade={...stale,token:previous.token};
  // The HTTP router checks actions too; an untyped internal caller must not
  // accidentally take a default upgrade branch or supply inherited fields.
  await assert.rejects(applyBuiltin(store,'other' as 'builtin-upgrade',upgrade),{status:400});
  const inherited=Object.assign(Object.create({id:upgrade.id}),{extra:true,token:upgrade.token,sha256:upgrade.sha256});
  await assert.rejects(applyBuiltin(store,'builtin-upgrade',inherited),{status:400});
  await applyBuiltin(store,'builtin-upgrade',upgrade);
  assert.equal((await previewBuiltin(store,'webdeck')).installedVersion,'0.1.1');
  assert.equal((await previewBuiltin(store,'knowledge-reading')).installedVersion,reading.availableVersion);
});

test('ordinary upload of the same marker never grants the built-in runtime',async t=>{
  const store=await isolated(t);
  const {bytes}=await readingPackage();
  await store.install(bytes);
  const {id,token}=await previewBuiltin(store,'knowledge-reading');
  await store.setEnabled(id,true,token);
  await assert.rejects(store.withReadingNotes((_,revision,open)=>open(revision)),ReadingRuntimeUnavailable);
});

test('an explicitly unavailable optional image does not suppress a verified sibling plan',async t=>{
  const store=await isolated(t);
  const snapshot=await store.status();
  const catalog=await builtinCatalog({
    status:async()=>snapshot,
    readingBuiltinDetails:async()=>{throw new ReadingRuntimeUnavailable();},
  });
  const validated=readBuiltinCatalog(catalog,snapshot);
  assert.ok(validated);
  assert.deepEqual(validated.previews.map(p=>p.id),['webdeck.bookmarks']);
  assert.ok(validated.manualIds.includes('knowledge.reading'));
  const {id,token,sha256}=validated.previews[0];
  const deck=catalog.entries.find(row=>row.id===id)!;
  const others=catalog.entries.filter(row=>row.id!==id);
  for(const invalid of [
    {...catalog,token:'0'.repeat(64)},
    {token,entries:others},
    {token,entries:[...catalog.entries,deck]},
    {token,entries:[deck]},
    ...[{mode:'operator-generated'},{token:'0'.repeat(64)},{sha256:'bad'},
        {installedVersion:'0.1.0'},{canUpgrade:true},{canRollback:true}]
      .map(change=>({token,entries:[...others,{...deck,...change}]})),
  ])assert.equal(readBuiltinCatalog(invalid,snapshot),null);
  await applyBuiltin(store,'builtin-install',{id,token,sha256});
  const installed=await store.status();
  assert.equal(readBuiltinCatalog(catalog,installed),null);
  assert.deepEqual(installed.plugins.map(p=>p.id),[id]);
  const current=readBuiltinCatalog(await builtinCatalog(store),installed);
  const rollback=current?.previews.find(p=>p.id===id);
  assert.ok(rollback?.canRollback&&rollback.rollbackSha256);
  assert.equal(rollback.canUpgrade,false);
});
