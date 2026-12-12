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
  await assert.rejects(manager.rollbackWebdeckRegistration(bytes(old),active.token),/stale activation state/);
  await assert.rejects(manager.rollbackWebdeckRegistration(bytes({...changed,manifest:old.manifest}),upgraded.token),/unchanged payload/);
  await mkdir(data);
  await assert.rejects(manager.rollbackWebdeckRegistration(bytes(old),upgraded.token),/no supervisor business data/);
  await rm(data,{recursive:true});
  const rolled=await manager.rollbackWebdeckRegistration(bytes(old),upgraded.token);
  assert.equal(rolled.plugins[0].version,'0.1.0');
  assert.equal(webdeckEnabled(rolled),true);
  assert.equal(rolled.statuses[0].desiredEnabled,true);
  assert.notEqual(rolled.token,upgraded.token);
  assert.deepEqual(await manager.status(),rolled);
  await assert.rejects(manager.rollbackWebdeckRegistration(bytes(old),rolled.token),/compatible registration/);
  const disabled=await manager.setEnabled(pkg.manifest.id,false,rolled.token);
  const updatedDisabled=await manager.upgradeWebdeckRegistration(bytes(pkg),disabled.token);
  const rolledDisabled=await manager.rollbackWebdeckRegistration(bytes(old),updatedDisabled.token);
  assert.equal(rolledDisabled.statuses[0].desiredEnabled,false);
  assert.equal(webdeckEnabled(rolledDisabled),false);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('builtin install rejects stale plan without creating or replacing an installation',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-install-plan-'));
 try{
  const manager=new FilesystemSupervisor(root),pkg=await packDirectory('plugins/webdeck/host-package');
  const bytes=Buffer.from(JSON.stringify(pkg));
  const initial=await manager.status();
  await assert.rejects(manager.install(bytes,'0'.repeat(64)),/stale activation state/);
  assert.deepEqual(await manager.status(),initial);
  await manager.install(bytes,initial.token);
  const installed=await manager.status();
  await assert.rejects(manager.install(bytes,initial.token),/stale activation state/);
  await assert.rejects(manager.install(bytes,installed.token),/plugin already installed/);
  assert.deepEqual(await manager.status(),installed);
 }finally{await rm(root,{recursive:true,force:true});}
});
