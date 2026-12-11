import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm,writeFile,mkdir,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import {PersistentResourceAuthority} from '../src/supervisor/kernel-resource-grants.ts';
import {withResourceAccess,type ResourcePrincipal} from '../src/supervisor/kernel-resource-access.ts';
import {withCatalogWriteLock,CATALOG_WRITE_LOCK_NAME} from '../src/supervisor/catalog-write-lock.ts';
import type {CatalogActivationRecord} from '../src/supervisor/catalog-activation.ts';
const manifest:PluginManifest={apiVersion:1,id:'managed.fixture',name:'Fixture',version:'1.0.0',kind:'service',dependencies:[],entrypoints:{service:'dist/run'},capabilities:['data.own'],resources:[{kind:'database',key:'records',retention:'business'}]};
function fixture(root:string){
 const instance=randomUUID(),revision=instance+':'+randomUUID(),principal:ResourcePrincipal={subjectId:'fixture-user',pluginId:manifest.id,installationId:instance};
 let enabled=true,draining=false;
 const catalog=():CatalogActivationRecord[]=>[{manifest,source:'managed',revision,desiredEnabled:enabled,admission:'ready'}];
 const provider=async()=>({catalog:catalog(),installationId:instance,runtimeReady:true,draining});
 const authority=new PersistentResourceAuthority(root,provider),identity=manifest.id+':database:records';
 return {authority,principal,revision,identity,provider,disable:()=>{enabled=false;},drain:()=>{draining=true;}};
}
test('persisted grant history, explicit confirmation, restart and revocation',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-resource-grants-'));
 try{
  const f=fixture(home),a=f.authority,p=f.principal,expires=Date.now()+60000;
  await assert.rejects(withResourceAccess(a,p,'records','read',async()=>assert.fail()),/grant/);
  await assert.rejects(a.approve(p,'records',['read'],expires,'stale',f.identity),/stale/);
  await assert.rejects(a.approve(p,'records',['read'],expires,f.revision,'other'),/confirm/);
  const g=await a.approve(p,'records',['read'],expires,f.revision,f.identity);
  const restarted=new PersistentResourceAuthority(home,f.provider);
  assert.equal(await withResourceAccess(restarted,p,'records','read',async x=>x.grantId),g.grantId);
  await assert.rejects(withResourceAccess(restarted,p,'records','compare-and-swap',async()=>assert.fail()),/grant/);
  await assert.rejects(a.approve(p,'records',['read'],expires,f.revision,f.identity),/revoke existing/);
  await restarted.revoke(g.grantId);
  await assert.rejects(withResourceAccess(a,p,'records','read',async()=>assert.fail()),/grant/);
  const next=await a.approve(p,'records',['read','compare-and-swap'],expires,f.revision,f.identity);
  assert.notEqual(next.grantId,g.grantId);
  assert.deepEqual((await restarted.list()).map(x=>x.state).sort(),['approved','revoked']);
  f.drain();await assert.rejects(withResourceAccess(a,p,'records','read',async()=>assert.fail()),/lifecycle/);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('grant and lifecycle mutations share the admitted callback lock; corrupt artifacts fail closed',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-resource-grants-'));
 try{
  const f=fixture(home),g=await f.authority.approve(f.principal,'records',['read'],Date.now()+60000,f.revision,f.identity);
  await withResourceAccess(f.authority,f.principal,'records','read',async()=>{
   await assert.rejects(f.authority.revoke(g.grantId),/catalog write coordination/);
   await assert.rejects(withCatalogWriteLock(home,async()=>f.disable()),/catalog write coordination/);
  });
  await withCatalogWriteLock(home,async()=>f.disable());
  await assert.rejects(withResourceAccess(f.authority,f.principal,'records','read',async()=>assert.fail()),/lifecycle/);
  await f.authority.revoke(g.grantId);
  await writeFile(join(home,'.resource-grants','.tmp-interrupted'),'fixture');
  await assert.rejects(f.authority.list(),/unexpected resource grant artifact/);
  await rm(join(home,'.resource-grants'),{recursive:true});
  await mkdir(join(home,'other'));await symlink(join(home,'other'),join(home,'.resource-grants'),'dir');
  await assert.rejects(f.authority.list(),/unsafe resource grant directory/);
 }finally{await rm(home,{recursive:true,force:true});}
});
test('outer lock cleanup failure preserves acknowledged result and blocks subsequent writes',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-catalog-cleanup-'));
 try{
  assert.equal(await withCatalogWriteLock(home,async()=>{
   await writeFile(join(home,CATALOG_WRITE_LOCK_NAME,'fixture'),'unexpected');
   return 'committed';
  }),'committed');
  await assert.rejects(withCatalogWriteLock(home,async()=>assert.fail()),/catalog write coordination/);
 }finally{await rm(home,{recursive:true,force:true});}
});
