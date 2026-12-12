import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,rm,rmdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {FilesystemSupervisor} from '../src/supervisor/filesystem.ts';
import {readUnifiedCatalog} from '../src/supervisor/unified-catalog.ts';

async function fixture(run:(root:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'lifeos-catalog-lock-'));
 const roots={LIFEOS_PLUGIN_HOME:join(dir,'plugins'),LIFEOS_MANAGED_HOME:join(dir,'managed'),LIFEOS_APPROVAL_HOME:join(dir,'approvals'),LIFEOS_RUNTIME_HOME:join(dir,'runs')};
 const previous=Object.entries(roots).map(([key,value])=>{const old=process.env[key];process.env[key]=value;return [key,old] as const;});
 try{await new FilesystemSupervisor(roots.LIFEOS_PLUGIN_HOME).status();await run(roots.LIFEOS_PLUGIN_HOME);}
 finally{for(const [key,old] of previous){if(old===undefined)delete process.env[key];else process.env[key]=old;}await rm(dir,{recursive:true,force:true});}
}

test('unified catalog waits for a cooperating static store holder to release its lock',()=>fixture(async root=>{
 const lock=join(root,'.lock');await mkdir(lock,{mode:0o700});
 // Deterministically hold the same exclusive directory lock used by status().
 // Only the simulated owner releases it; the catalog must acquire its own lock.
 const [catalog]=await Promise.all([readUnifiedCatalog(),delay(75).then(()=>rmdir(lock))]);
 assert.deepEqual(catalog.entries,[]);
 const web=new FilesystemSupervisor(root,undefined,undefined,500);
 const [status,second]=await Promise.all([web.status(),readUnifiedCatalog()]);
 assert.deepEqual(status.statuses,[]);assert.deepEqual(second.entries,[]);
}));

test('unified catalog fails closed and preserves a persistent static store lock',()=>fixture(async root=>{
 const lock=join(root,'.lock');await mkdir(lock,{mode:0o700});
 const marker=join(lock,'owner-fixture');await writeFile(marker,'still owned');
 await assert.rejects(readUnifiedCatalog(),/store locked; inspect previous operation before recovery/);
 assert.equal(await readFile(marker,'utf8'),'still owned');
 await assert.rejects(new FilesystemSupervisor(root).status(),/store locked/);
}));
