import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
import type { PluginManifest } from '../packages/plugin-sdk/src/index.ts';
const key=(id:string)=>createHash('sha256').update(id).digest('hex');
const manifest=(id='demo.notes'):PluginManifest=>({apiVersion:1,id,name:id,version:'0.1.0',kind:'native',dependencies:[],entrypoints:{ui:'dist/index.html'},capabilities:[],resources:[{kind:'file',key:'notes',retention:'business'},{kind:'cache',key:'preview',retention:'runtime'}]});
function pkg(m=manifest()){
  const b=Buffer.from('<h1>test plugin</h1>');
  return Buffer.from(JSON.stringify({format:1,manifest:m,files:m.kind==='composite'?[]:[{path:'dist/index.html',bytes:b.length,sha256:createHash('sha256').update(b).digest('hex'),content:b.toString('base64')}]}));
}
async function fixture(fn:(s:FilesystemSupervisor,root:string)=>Promise<void>){
 const root=await mkdtemp(join(tmpdir(),'lifeos-supervisor-'));try{await fn(new FilesystemSupervisor(root),root);}finally{await rm(root,{recursive:true,force:true});}
}
test('install persists real package files and isolated resource directories',()=>fixture(async(s,r)=>{
 const m=manifest();assert.deepEqual(await s.install(pkg(m)),{id:m.id,installed:true,execution:false,restoredData:false});
 assert.equal(await readFile(join(r,'installed',key(m.id),'payload/dist/index.html'),'utf8'),'<h1>test plugin</h1>');
 assert.deepEqual(await readdir(join(r,'installed',key(m.id),'runtime/cache')),['preview']);
 assert.deepEqual(await new FilesystemSupervisor(r).list(),[m]);
}));
test('duplicate installation and corrupt package leave original intact',()=>fixture(async(s,r)=>{
 await s.install(pkg());await assert.rejects(s.install(pkg()),/already installed/);await assert.rejects(s.install(Buffer.from('{}')));
 assert.equal((await s.list()).length,1);assert.deepEqual(await readdir(join(r,'transactions')),[]);
}));
test('uninstall keeps business data and compatible reinstall restores it',()=>fixture(async(s,r)=>{
 const m=manifest();await s.install(pkg(m));const file=join(r,'business',key(m.id),'notes','note.txt');await writeFile(file,'private fixture');
 const p=await s.plan(m.id);assert.deepEqual(p.businessData,[m.id]);
 assert.deepEqual(await s.uninstall(m.id,{token:p.token,data:'keep'}),{removed:[m.id],retained:[m.id],purged:[]});
 assert.deepEqual(await readdir(join(r,'installed')),[]);assert.equal(await readFile(file,'utf8'),'private fixture');
 assert.equal((await s.install(pkg(m))).restoredData,true);
 assert.equal(await readFile(file,'utf8'),'private fixture');
}));
test('purge requires second confirmation and removes only owned data',()=>fixture(async(s,r)=>{
 const m=manifest(),other=manifest('demo.other');await s.install(pkg(m));await s.install(pkg(other));
 const p=await s.plan(m.id);await assert.rejects(s.uninstall(m.id,{token:p.token,data:'purge'}),/second confirmation/);
 assert.equal((await s.list()).length,2);
 await s.uninstall(m.id,{token:p.token,data:'purge',confirmPurge:m.id});
 assert.deepEqual(await readdir(join(r,'business')),[key(other.id)]);
 assert.deepEqual(await readdir(join(r,'installed')),[key(other.id)]);
 assert.deepEqual(await readdir(join(r,'transactions')),[]);
}));
test('parent uninstall includes descendants and respects dependent blockers',()=>fixture(async(s)=>{
 const parent={...manifest('demo.parent'),kind:'composite' as const,entrypoints:{},resources:[]};
 const child={...manifest('demo.child'),parent:parent.id};const other={...manifest('demo.other'),dependencies:[{id:child.id,version:child.version}]};
 await assert.rejects(s.install(pkg(child)),/missing parent/);await s.install(pkg(parent));await s.install(pkg(child));await s.install(pkg(other));
 let p=await s.plan(parent.id);assert.deepEqual(p.affected,[child.id,parent.id]);assert.deepEqual(p.blockers,[other.id]);
 await assert.rejects(s.uninstall(parent.id,{token:p.token,data:'keep'}),/block/);
 const q=await s.plan(other.id);await s.uninstall(other.id,{token:q.token,data:'keep'});
 await assert.rejects(s.uninstall(parent.id,{token:p.token,data:'keep'}),/stale/);
 p=await s.plan(parent.id);await s.uninstall(parent.id,{token:p.token,data:'keep'});assert.deepEqual(await s.list(),[]);
}));
test('stale plan cannot uninstall a new installation with same manifest',()=>fixture(async(s)=>{
 await s.install(pkg());const p=await s.plan('demo.notes');await s.uninstall(p.id,{token:p.token,data:'keep'});await s.install(pkg());
 await assert.rejects(s.uninstall(p.id,{token:p.token,data:'keep'}),/stale/);
}));
test('retained business data blocks incompatible reinstall',()=>fixture(async(s,r)=>{
 const m=manifest();await s.install(pkg(m));const p=await s.plan(m.id);await s.uninstall(m.id,{token:p.token,data:'keep'});
 await assert.rejects(s.install(pkg({...m,version:'0.2.0'})),/compatible/);assert.deepEqual(await readdir(join(r,'installed')),[]);
 assert.equal((await s.install(pkg(m))).restoredData,true);
}));
test('unsupported execution and database claims fail closed',()=>fixture(async(s)=>{
 const m=manifest();await assert.rejects(s.install(pkg({...m,capabilities:['data.own']})),/unsupported/);
 await assert.rejects(s.install(pkg({...m,resources:[{kind:'database',key:'notes',retention:'business'}]})),/unsupported/);
 assert.deepEqual(await s.list(),[]);
}));
test('lock and unfinished transaction block operations; symlink store rejected',()=>fixture(async(s,r)=>{
 await mkdir(join(r,'.lock'));await assert.rejects(s.list(),/locked/);await rm(join(r,'.lock'),{recursive:true});
 await s.list();await mkdir(join(r,'transactions','leftover'));await assert.rejects(s.list(),/unfinished/);
 await rm(join(r,'transactions','leftover'),{recursive:true});await rm(join(r,'installed'),{recursive:true});await symlink(join(r,'business'),join(r,'installed'));
 await assert.rejects(s.list(),/unsafe directory/);
}));
