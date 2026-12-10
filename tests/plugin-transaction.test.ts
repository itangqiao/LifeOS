import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rename, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recoverTransactions, transact } from '../src/supervisor/transactions.ts';
const id='11111111-1111-4111-8111-111111111111',key='a'.repeat(64),other='b'.repeat(64);
async function fixture(fn:(r:string)=>Promise<void>){
 const r=await mkdtemp(join(tmpdir(),'lifeos-tx-'));try{for(const name of ['installed','business','transactions'])await mkdir(join(r,name));await fn(await import('node:fs/promises').then(fs=>fs.realpath(r)));}finally{await rm(r,{recursive:true,force:true});}
}
async function journal(r:string,direction:'install'|'uninstall',entries=[{area:'installed',key}]){
 const tx=join(r,'transactions',id);await mkdir(tx);await writeFile(join(tx,'journal.json'),JSON.stringify({version:1,direction,entries}));return tx;
}
test('interrupted uncommitted uninstall restores moved files',()=>fixture(async r=>{
 const target=join(r,'installed',key);await mkdir(target);await writeFile(join(target,'test'),'preserve');
 const tx=await journal(r,'uninstall');await rename(target,join(tx,'installed-'+key));
 await recoverTransactions(r);assert.equal(await readFile(join(target,'test'),'utf8'),'preserve');assert.deepEqual(await readdir(join(r,'transactions')),[]);
}));
test('committed uninstall cleans only transaction payload',()=>fixture(async r=>{
 const tx=await journal(r,'uninstall');await mkdir(join(tx,'installed-'+key));await writeFile(join(tx,'committed'),'');
 await mkdir(join(r,'business',key));await recoverTransactions(r);
 assert.deepEqual(await readdir(join(r,'installed')),[]);assert.deepEqual(await readdir(join(r,'business')),[key]);assert.deepEqual(await readdir(join(r,'transactions')),[]);
}));
test('partially published install rolls back new data and preserves unrelated data',()=>fixture(async r=>{
 const tx=await journal(r,'install',[{area:'business',key},{area:'installed',key}]);
 await mkdir(join(tx,'installed-'+key));await mkdir(join(r,'business',key));await mkdir(join(r,'business',other));
 await recoverTransactions(r);assert.deepEqual(await readdir(join(r,'installed')),[]);assert.deepEqual(await readdir(join(r,'business')),[other]);
}));
test('committed install retains published files and removes journal',()=>fixture(async r=>{
 const tx=await journal(r,'install');await mkdir(join(r,'installed',key));await writeFile(join(tx,'committed'),'');
 await recoverTransactions(r);assert.deepEqual(await readdir(join(r,'installed')),[key]);assert.deepEqual(await readdir(join(r,'transactions')),[]);
}));
test('ambiguous journal fails closed without partial rollback',()=>fixture(async r=>{
 const tx=await journal(r,'uninstall',[{area:'installed',key},{area:'business',key}]);
 await mkdir(join(tx,'installed-'+key));await mkdir(join(tx,'business-'+key));await mkdir(join(r,'business',key));
 await assert.rejects(recoverTransactions(r),/ambiguous/);assert.deepEqual(await readdir(join(r,'installed')),[]);assert.ok((await readdir(tx)).includes('installed-'+key));
}));
test('orphan staging and garbage are removed; invalid journal fails closed',()=>fixture(async r=>{
 await mkdir(join(r,'transactions','stage-'+id));await mkdir(join(r,'transactions','garbage-'+id));await recoverTransactions(r);
 assert.deepEqual(await readdir(join(r,'transactions')),[]);
 await journal(r,'uninstall',[{area:'installed',key:'../unsafe'}]);await assert.rejects(recoverTransactions(r),/invalid transaction entry/);
}));
test('failed staging is cleaned without publishing',()=>fixture(async r=>{
 await assert.rejects(transact(r,'install',[{area:'installed',key}],async s=>{await mkdir(join(s,'installed-'+key));throw Error('simulated staging failure');}),/simulated/);
 assert.deepEqual(await readdir(join(r,'installed')),[]);assert.deepEqual(await readdir(join(r,'transactions')),[]);
}));
