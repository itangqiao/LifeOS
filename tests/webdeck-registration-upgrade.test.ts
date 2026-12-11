import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {packDirectory} from '../packages/plugin-sdk/src/package.ts';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {webdeckEnabled} from '../src/modules/webdeck-entry.ts';

test('WebDeck registration upgrade preserves effective state, rejects stale and changed payload',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-webdeck-upgrade-'));
 try{
  const manager=new FilesystemSupervisor(root);
  const pkg=await packDirectory('plugins/webdeck/host-package');
  assert.equal(pkg.manifest.version,'0.1.1');
  const old={...pkg,manifest:{...pkg.manifest,version:'0.1.0'}};
  const bytes=(p:unknown)=>Buffer.from(JSON.stringify(p));
  await manager.install(bytes(old));
  const initial=await manager.status();
  const active=await manager.setEnabled(pkg.manifest.id,true,initial.token);
  assert.equal(webdeckEnabled(active),true);
  await assert.rejects(manager.upgradeWebdeckRegistration(bytes(pkg),initial.token),/stale activation state/);
  const bad=Buffer.from('changed payload');
  const changed={...pkg,files:[{...pkg.files[0],bytes:bad.length,content:bad.toString('base64'),sha256:createHash('sha256').update(bad).digest('hex')}]};
  await assert.rejects(manager.upgradeWebdeckRegistration(bytes(changed),active.token),/unchanged payload/);
  const data=join(root,'business',createHash('sha256').update(pkg.manifest.id).digest('hex'));
  await mkdir(data);
  await assert.rejects(manager.upgradeWebdeckRegistration(bytes(pkg),active.token),/no supervisor business data/);
  await rm(data,{recursive:true});
  const upgraded=await manager.upgradeWebdeckRegistration(bytes(pkg),active.token);
  assert.equal(upgraded.plugins[0].version,'0.1.1');
  assert.equal(webdeckEnabled(upgraded),true);
  assert.equal(upgraded.statuses[0].desiredEnabled,true);
  assert.notEqual(upgraded.token,active.token);
  assert.deepEqual(await manager.status(),upgraded);
  await assert.rejects(manager.upgradeWebdeckRegistration(bytes(pkg),upgraded.token),/compatible registration/);
 }finally{await rm(root,{recursive:true,force:true});}
});
