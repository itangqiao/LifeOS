import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('持久化与并发 revision 保护',async()=>{
 const temp=await mkdtemp(join(tmpdir(),'lifeos-test-'));process.env.LIFEOS_DATA_DIR=temp;
 try{const {readState,mutate,plan}=await import('../src/modules/persistence/planning-state-file.ts');assert.equal((await readState()).revision,0);
 const results=await Promise.allSettled([mutate({id:'network.trace',action:'install',revision:0}),mutate({id:'intel',action:'install',revision:0})]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.filter(x=>x.status==='rejected').length,1);
 const s=await readState();assert.equal(s.revision,1);assert.equal(s.entries['network.trace'].installed,true);
 const p=await plan('network');await mutate({id:'network',action:'uninstall',revision:p.revision,confirmed:true,data:'keep'});
 assert.deepEqual((await readState()).retained,['network.trace','network.local','network']);
 }finally{await rm(temp,{recursive:true,force:true});}
});
