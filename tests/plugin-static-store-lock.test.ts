import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rmdir,rm,stat,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {acquireStaticStoreLock} from '../src/supervisor/static-store-lock.ts';
async function fixture(fn:(root:string)=>Promise<void>){const root=await mkdtemp(join(tmpdir(),'lifeos-static-lock-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
test('web opt-in waits for a cooperating static reader; ordinary caller remains fail-fast',()=>fixture(async root=>{
 const lock=join(root,'.lock');await mkdir(lock);
 await assert.rejects(new FilesystemSupervisor(root).status(),/store locked/);
 const pending=new FilesystemSupervisor(root,undefined,undefined,500).status();
 const release=delay(45).then(()=>rmdir(lock));const [snapshot]=await Promise.all([pending,release]);
 assert.deepEqual(snapshot.plugins,[]);await assert.rejects(stat(lock),/ENOENT/);
}));
test('bounded acquisition preserves persistent lock and rejects abnormal files and symlinks',()=>fixture(async root=>{
 const lock=join(root,'.lock');await mkdir(lock);
 await assert.rejects(acquireStaticStoreLock(lock,60),/store locked/);assert.equal((await stat(lock)).isDirectory(),true);
 await rmdir(lock);await writeFile(lock,'fixture');
 await assert.rejects(acquireStaticStoreLock(lock,500),/store locked/);assert.equal((await stat(lock)).isFile(),true);
 await rm(lock);const target=join(root,'target');await mkdir(target);await symlink(target,lock);
 await assert.rejects(acquireStaticStoreLock(lock,500),/store locked/);assert.equal((await stat(target)).isDirectory(),true);
 await assert.rejects(acquireStaticStoreLock(lock,1001),/invalid static store lock wait/);
}));
test('concurrent opt-in status observations serialize without changing tokens',()=>fixture(async root=>{
 const snapshots=await Promise.all(Array.from({length:6},()=>new FilesystemSupervisor(root,undefined,undefined,500).status()));
 assert.equal(new Set(snapshots.map(s=>s.token)).size,1);
}));
