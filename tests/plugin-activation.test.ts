import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile,writeFile,unlink,symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import { parseActivation } from '../src/supervisor/web-policy.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
const key=(s:string)=>createHash('sha256').update(s).digest('hex');
const m=(id='demo.notes'):PluginManifest=>({apiVersion:1,id,name:id,version:'0.1.0',kind:'native',dependencies:[],entrypoints:{ui:'dist/index.html'},capabilities:[],resources:[]});
function pkg(manifest=m()){
 const b=Buffer.from('<h1>Notes</h1>');return Buffer.from(JSON.stringify({format:1,manifest,files:manifest.kind==='composite'?[]:[{path:'dist/index.html',bytes:b.length,sha256:key(b.toString()),content:b.toString('base64')}]}));
}
async function fixture(fn:(s:FilesystemSupervisor,r:string)=>Promise<void>){const r=await mkdtemp(join(tmpdir(),'lifeos-activation-'));try{await fn(new FilesystemSupervisor(r),r);}finally{await rm(r,{recursive:true,force:true});}}
const toggle=async(s:FilesystemSupervisor,id:string,enabled:boolean)=>s.setEnabled(id,enabled,(await s.status()).token);
test('installation starts disabled; activation persists and gates preview',()=>fixture(async(s,r)=>{
 await s.install(pkg());assert.equal((await s.status()).statuses[0].effective,false);await assert.rejects(s.preview('demo.notes'),/inactive/);
 await toggle(s,'demo.notes',true);assert.equal((await new FilesystemSupervisor(r).status()).statuses[0].effective,true);
 assert.equal((await s.preview('demo.notes')).html,'<h1>Notes</h1>');
 await toggle(s,'demo.notes',false);await assert.rejects(s.preview('demo.notes'),/inactive/);
}));
test('parent and dependency switches pause child without erasing desired state',()=>fixture(async(s)=>{
 const p={...m('demo.parent'),kind:'composite' as const,entrypoints:{}},dep=m('demo.dep'),child={...m('demo.child'),parent:p.id,dependencies:[{id:dep.id,version:dep.version}]};
 await s.install(pkg(p));await s.install(pkg(dep));await s.install(pkg(child));
 await assert.rejects(toggle(s,child.id,true),/inactive dependencies/);
 await toggle(s,p.id,true);await toggle(s,dep.id,true);await toggle(s,child.id,true);
 await toggle(s,p.id,false);let c=(await s.status()).statuses.find(x=>x.manifest.id===child.id)!;assert.equal(c.desiredEnabled,true);assert.equal(c.effective,false);
 await toggle(s,p.id,true);await toggle(s,dep.id,false);await assert.rejects(s.preview(child.id),/inactive/);
 await toggle(s,dep.id,true);assert.equal((await s.status()).statuses.find(x=>x.manifest.id===child.id)?.effective,true);
}));
test('stale activation token and uninstall plan cannot survive switch changes',()=>fixture(async(s)=>{
 await s.install(pkg());const old=await s.status(),plan=await s.plan('demo.notes');
 await toggle(s,'demo.notes',true);await toggle(s,'demo.notes',false);
 await assert.rejects(s.setEnabled('demo.notes',true,old.token),/stale/);
 await assert.rejects(s.uninstall('demo.notes',{token:plan.token,data:'keep'}),/stale/);
}));
test('legacy receipts default disabled; no migration writes on list',()=>fixture(async(s,r)=>{
 await s.install(pkg());const p=join(r,'installed',key('demo.notes'),'receipt.json');
 const receipt=JSON.parse(await readFile(p,'utf8'));delete receipt.desiredEnabled;delete receipt.stateVersion;await writeFile(p,JSON.stringify(receipt));
 assert.equal((await s.status()).statuses[0].desiredEnabled,false);assert.equal(JSON.parse(await readFile(p,'utf8')).desiredEnabled,undefined);
 await toggle(s,'demo.notes',true);assert.equal(JSON.parse(await readFile(p,'utf8')).desiredEnabled,true);
}));
test('static source preview refuses symlink entry and composite page',()=>fixture(async(s,r)=>{
 await s.install(pkg());await toggle(s,'demo.notes',true);
 const target=join(r,'installed',key('demo.notes'),'payload/dist/index.html');await unlink(target);await symlink(join(r,'installed',key('demo.notes'),'receipt.json'),target);
 await assert.rejects(s.preview('demo.notes'),/unsafe/);
 const c={...m('demo.group'),kind:'composite' as const,entrypoints:{}};await s.install(pkg(c));await toggle(s,c.id,true);await assert.rejects(s.preview(c.id),/no static page/);
}));
test('activation web input validates boolean, id and snapshot token',()=>{
 const base={id:'demo.notes',enabled:true,token:'a'.repeat(64)},parse=(v:unknown)=>parseActivation(Buffer.from(JSON.stringify(v)));
 assert.deepEqual(parse(base),base);for(const v of [{...base,enabled:'true'},{...base,id:'../x'},{...base,token:'bad'},{...base,extra:1}])assert.throws(()=>parse(v),/启停参数/);
});

test('activation revision is private to one installation and changes across missed switches',()=>fixture(async(s,r)=>{
 const id='demo.notes',other='demo.other';
 const rev=async(store=s)=>(await store.status()).statuses.find(row=>row.manifest.id===id)!.activationRevision!;
 await s.install(pkg());await toggle(s,id,true);
 const first=await rev();assert.match(first,/^[a-f0-9]{64}$/);
 const receipt=JSON.parse(await readFile(join(r,'installed',key(id),'receipt.json'),'utf8'));
 assert.equal(JSON.stringify((await s.status()).statuses).includes(receipt.installation),false);
 assert.equal(await rev(new FilesystemSupervisor(r)),first);
 await s.install(pkg(m(other)));await toggle(s,other,true);await toggle(s,id,true);
 assert.equal(await rev(),first);
 await assert.rejects(s.setEnabled(id,false,first),/stale/);
 assert.equal(await rev(),first);
 await toggle(s,id,false);await toggle(s,id,true);const second=await rev();assert.notEqual(second,first);
 await s.uninstall(id,{token:(await s.plan(id)).token,data:'keep'});
 await s.install(pkg());await toggle(s,id,true);assert.notEqual(await rev(),second);
}));
