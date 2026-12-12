import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,readdir,stat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {observeFamilyArchive,familyArchiveOperation,parseFamilyOperation,FamilyConflict} from '../src/supervisor/family-archive-host.ts';
import {parsePackage} from '../packages/plugin-sdk/src/package.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/family-graph/manifest.json',import.meta.url),'utf8'));
const payload=Buffer.from('<html>fixture</html>'),pkg=Buffer.from(JSON.stringify(parsePackage({format:1,manifest,files:[{path:'dist/index.html',bytes:payload.length,sha256:createHash('sha256').update(payload).digest('hex'),content:payload.toString('base64')}]})));
async function install(root:string){
 const s=new FilesystemSupervisor(root);await s.install(pkg);await s.setEnabled(manifest.id,true,(await s.status()).token);return s;
}
async function init(root:string){
 const empty=await observeFamilyArchive(root);
 await familyArchiveOperation(root,{action:'initialize',installationRevision:empty.installationRevision,confirm:'family.graph'});
 return observeFamilyArchive(root);
}
const patch=[{op:'add-person',person:{id:'parent',name:'测试父亲',sex:'male'}},{op:'add-link',link:{from:'parent',to:'ego',kind:'parent'}}];
async function plan(root:string,version:string){
 const x=await familyArchiveOperation(root,{action:'preview',version,patch});assert.ok('candidateDigest' in x);return x;
}
test('fixed archive is empty until explicit initialization; preview and CAS survive re-open and reject stale edits',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-family-host-'));
 try{
  await assert.rejects(observeFamilyArchive(root),/family installation inactive/);
  await install(root);const e=await observeFamilyArchive(root);assert.equal(e.family,null);assert.deepEqual(await readdir(join(root,'business')),[]);
  const s=await init(root);assert.equal(s.family?.people.length,1);assert.equal(s.family?.focus,'ego');assert.equal(s.family?.people[0].name,'小明');assert.ok(s.version);
  await assert.rejects(familyArchiveOperation(root,{action:'initialize',installationRevision:s.installationRevision,confirm:'family.graph'}),FamilyConflict);
  const p=await plan(root,s.version),digest=p.candidateDigest;
  assert.equal((await observeFamilyArchive(root)).family?.people.length,1);
  await assert.rejects(familyArchiveOperation(root,{action:'commit',version:s.version,patch,candidateDigest:'0'.repeat(64),confirm:'0'.repeat(64)}),FamilyConflict);
  await familyArchiveOperation(root,{action:'commit',version:s.version,patch,candidateDigest:digest,confirm:digest});
  const fresh=await observeFamilyArchive(root);assert.equal(fresh.family?.people.length,2);assert.notEqual(fresh.version,s.version);
  await assert.rejects(familyArchiveOperation(root,{action:'commit',version:s.version,patch,candidateDigest:digest,confirm:digest}),FamilyConflict);
  const dirs=await readdir(join(root,'business'));assert.equal(dirs.length,1);
  const dir=join(root,'business',dirs[0]);assert.equal((await stat(dir)).mode&0o077,0);assert.equal((await stat(join(dir,'current.json'))).mode&0o077,0);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('disable, keep-data uninstall, reinstall and confirmed purge use existing lifecycle transactions',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-family-host-'));
 try{
  let s=await install(root);const before=await init(root);
  await s.setEnabled(manifest.id,false,(await s.status()).token);await assert.rejects(observeFamilyArchive(root),/inactive/);
  const plan=await s.plan(manifest.id);assert.deepEqual(plan.businessData,[manifest.id]);
  assert.deepEqual((await s.uninstall(manifest.id,{token:plan.token,data:'keep'})).retained,[manifest.id]);
  await assert.rejects(observeFamilyArchive(root),/inactive/);
  s=await install(root);const retained=await observeFamilyArchive(root);assert.deepEqual(retained.family,before.family);assert.notEqual(retained.version,before.version);
  await assert.rejects(familyArchiveOperation(root,{action:'preview',version:before.version,patch}),FamilyConflict);
  const purge=await s.plan(manifest.id);
  await assert.rejects(s.uninstall(manifest.id,{token:purge.token,data:'purge'}),/second confirmation/);
  assert.deepEqual((await s.uninstall(manifest.id,{token:purge.token,data:'purge',confirmPurge:manifest.id})).purged,[manifest.id]);
  await install(root);assert.equal((await observeFamilyArchive(root)).family,null);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('encrypted backup restore uses bound preview, explicit confirmation and new version',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-family-host-'));
 try{
  await install(root);const s=await init(root);assert.ok(s.version);
  const passphrase='fixture-only-secret-long';
  const b=await familyArchiveOperation(root,{action:'backup',version:s.version,passphrase,confirm:s.version});assert.ok('backup' in b);
  const p=await plan(root,s.version);
  await familyArchiveOperation(root,{action:'commit',version:s.version,patch,candidateDigest:p.candidateDigest,confirm:p.candidateDigest});
  const changed=await observeFamilyArchive(root);
  const request={version:changed.version,installationRevision:changed.installationRevision,backup:b.backup,passphrase};
  await assert.rejects(familyArchiveOperation(root,{action:'restore-preview',...request,passphrase:'wrong-fixture-secret'}));
  const v=await familyArchiveOperation(root,{action:'restore-preview',...request});assert.ok('candidateDigest' in v);
  await familyArchiveOperation(root,{action:'restore',...request,candidateDigest:v.candidateDigest,confirm:v.candidateDigest});
  const restored=await observeFamilyArchive(root);assert.deepEqual(restored.family,s.family);assert.notEqual(restored.version,s.version);assert.notEqual(restored.version,changed.version);
  await assert.rejects(familyArchiveOperation(root,{action:'restore',...request,candidateDigest:v.candidateDigest,confirm:v.candidateDigest}),FamilyConflict);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('unsafe paths, malformed commands and symlink archive refused',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-family-host-'));
 try{
  for(const op of [{action:'initialize',path:'/tmp'},{action:'read',path:'../'},{action:'commit',version:'x',patch:[]},{action:'backup',version:'x',passphrase:'secret'}])assert.throws(()=>parseFamilyOperation(op));
  await install(root);await init(root);const [name]=await readdir(join(root,'business')),path=join(root,'business',name,'current.json');
  await rm(path);await symlink(join(root,'business',name,'owner.json'),path);
  await assert.rejects(observeFamilyArchive(root));
 }finally{await rm(root,{recursive:true,force:true});}
});
