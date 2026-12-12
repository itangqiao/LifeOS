import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {parseDeliveryInput,saveDelivery,readDelivery,fetchDeliveryGithub,DeliveryConflict,DeliveryInvalid} from '../src/supervisor/plugin-delivery.ts';
import {deliveryConflicts,type DeliveryInput} from '../src/modules/plugin-delivery.ts';
const input:DeliveryInput={pluginId:'webdeck.bookmarks',window:'A',title:'fixture task',priority:'P0',state:'doing',pr:133,acceptance:'pending',evidenceSha:'',steps:'',result:''};
test('delivery validation requires commit and actual manual evidence to complete',()=>{
 assert.deepEqual(parseDeliveryInput(input),input);
 assert.throws(()=>parseDeliveryInput({...input,pluginId:'../secret'}),DeliveryInvalid);
 assert.throws(()=>parseDeliveryInput({...input,state:'done'}),DeliveryInvalid);
 assert.throws(()=>parseDeliveryInput({...input,acceptance:'passed'}),DeliveryInvalid);
 assert.throws(()=>parseDeliveryInput({...input,pr:1.5}),DeliveryInvalid);
 assert.throws(()=>parseDeliveryInput({...input,command:'arbitrary'}),DeliveryInvalid);
 assert.equal(parseDeliveryInput({...input,state:'done',acceptance:'passed',evidenceSha:'a'.repeat(40),steps:'actual test',result:'recorded'}).state,'done');
});
test('delivery private storage, concurrent stale revision and conflicts',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-delivery-'));
 try{
 assert.deepEqual(await readDelivery(root),{revision:0,rows:[]});
 const a=await saveDelivery(root,{revision:0,id:null,record:input});
 assert.equal(a.revision,1);
 await assert.rejects(saveDelivery(root,{revision:0,id:null,record:input}),DeliveryConflict);
 const b=await saveDelivery(root,{revision:1,id:null,record:{...input,window:'B'}});
 assert.equal(b.rows.length,2);assert.equal(deliveryConflicts(b.rows).size,2);
 assert.equal((await stat(join(root,'.kernel-delivery','records.json'))).mode&0o077,0);
 assert.deepEqual(await readDelivery(root),b);
 const c=await saveDelivery(root,{revision:2,id:a.rows[0].id,record:{...input,state:'todo'}});
 assert.equal(c.rows.length,2);assert.equal(deliveryConflicts(c.rows).size,0);
 await rm(join(root,'.kernel-delivery','records.json'));await symlink('/etc/passwd',join(root,'.kernel-delivery','records.json'));
 await assert.rejects(readDelivery(root));await assert.rejects(saveDelivery(root,{revision:3,id:null,record:input}));
 }finally{await rm(root,{recursive:true,force:true});}
});
test('GitHub observation scopes current exact head and records actual browser job step separately',async()=>{
 const sha='a'.repeat(40),calls:string[]=[];
 const fake=async(url:RequestInfo|URL)=>{const u=String(url);calls.push(u);assert.ok(u.startsWith('https://api.github.com/repos/itangqiao/LifeOS/'));
 if(u.endsWith('/pulls/133'))return Response.json({number:133,title:'fixture PR',head:{sha,ref:'product/fixture'},base:{ref:'main',repo:{full_name:'itangqiao/LifeOS'}},state:'open',draft:true,mergeable:null});
 if(u.includes('/actions/runs?'))return Response.json({total_count:2,workflow_runs:[{id:12,head_sha:sha,name:'Business application workspace',status:'completed',conclusion:'success',run_attempt:2},{id:13,head_sha:'b'.repeat(40),name:'old',status:'completed',conclusion:'success'}]});
 if(u.endsWith('/actions/runs/12/attempts/2/jobs?per_page=30'))return Response.json({jobs:[{id:99,steps:[{name:'Real business packages and workspace lifecycle (fictional/offline data)',conclusion:'failure'}]}]});
 throw Error('unexpected request');};
 const v=await fetchDeliveryGithub(133,fake);assert.equal(v.head,sha);assert.equal(v.runs.length,1);assert.equal(v.runs[0].browserSteps?.[0].conclusion,'failure');assert.equal(calls.length,3);
 await assert.rejects(fetchDeliveryGithub(-1,fake),DeliveryInvalid);
 await assert.rejects(fetchDeliveryGithub(133,async()=>new Response('',{status:403})));
});

test('relinking a delivery requires a new acceptance record, preserves existing record on rejection',async()=>{
 const root=await mkdtemp(join(tmpdir(),'lifeos-delivery-relink-'));
 try{
  const passed={...input,state:'done',acceptance:'passed',evidenceSha:'a'.repeat(40),steps:'fixture steps',result:'fixture pass'} as DeliveryInput;
  const a=await saveDelivery(root,{revision:0,id:null,record:passed});
  await assert.rejects(saveDelivery(root,{revision:1,id:a.rows[0].id,record:{...passed,pr:134}}),DeliveryInvalid);
  await assert.rejects(saveDelivery(root,{revision:1,id:a.rows[0].id,record:{...passed,pluginId:'family.graph'}}),DeliveryInvalid);
  assert.deepEqual(await readDelivery(root),a);
  const b=await saveDelivery(root,{revision:1,id:a.rows[0].id,record:{...input,pr:134,state:'todo'}});
  assert.equal(b.rows[0].acceptance,'pending');assert.equal(b.rows[0].evidenceSha,'');
 }finally{await rm(root,{recursive:true,force:true});}
});
