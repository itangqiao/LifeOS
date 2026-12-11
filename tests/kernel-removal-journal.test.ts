import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {PluginManifest} from '../packages/plugin-sdk/src/index.ts';
import type {CatalogWriteRecord} from '../src/supervisor/catalog-write-plan.ts';
import {planOwnedResources} from '../src/supervisor/catalog-ownership.ts';
import {prepareRemovalJournal,reconcileRemovalJournal,validateRemovalJournal} from '../src/supervisor/catalog-removal-journal.ts';
import {RemovalJournalStore} from '../src/supervisor/catalog-removal-store.ts';
const group=(id:string,extra:Partial<PluginManifest>={}):PluginManifest=>({apiVersion:1,id,name:id,version:'1.0.0',kind:'composite',dependencies:[],entrypoints:{},capabilities:[],resources:[],...extra});
const parent=group('demo.root',{resources:[{kind:'file',key:'notes',retention:'business'}]});
const child=group('managed.child',{parent:parent.id,kind:'tool',entrypoints:{service:'dist/run'},resources:[{kind:'process',key:'worker',retention:'runtime'}]});
const record=(manifest:PluginManifest,source:CatalogWriteRecord['source']):CatalogWriteRecord=>({manifest,source,revision:'rev-'+manifest.id,desiredEnabled:false});
const p=record(parent,'static'),c=record(child,'managed'),records=[p,c];
test('mixed keep-data plan scopes ownership and requires disabled targets',()=>{
 const plan=prepareRemovalJournal(records,parent.id);
 assert.deepEqual(plan.journal.steps.map(s=>s.id),[child.id,parent.id]);
 assert.deepEqual(plan.resources.map(r=>[r.identity,r.disposition]),[['managed.child:process:worker','remove-runtime'],['demo.root:file:notes','retain-business']]);
 assert.equal(plan.sharedImages,'retain');assert.equal(plan.audit,'retain');
 assert.equal(planOwnedResources(records,[parent.id],'purge')[0].disposition,'explicit-purge-required');
 assert.throws(()=>prepareRemovalJournal([p,{...c,desiredEnabled:true}],parent.id),/disable plugin/);
 assert.throws(()=>planOwnedResources(records,[parent.id,parent.id],'keep'),/duplicate/);
});
test('recover only one committed step ahead; reject stale identities, changed scope and forged plans',()=>{
 const {journal}=prepareRemovalJournal(records,parent.id);
 assert.equal(reconcileRemovalJournal(journal,records).next?.id,child.id);
 const recovered=reconcileRemovalJournal(journal,[p]);
 assert.equal(recovered.journal.completed,1);assert.equal(recovered.next?.id,parent.id);
 assert.equal(reconcileRemovalJournal(recovered.journal,[]).complete,true);
 assert.throws(()=>reconcileRemovalJournal(journal,[]),/ambiguous/);
 assert.throws(()=>reconcileRemovalJournal(recovered.journal,records),/ambiguous/);
 assert.throws(()=>reconcileRemovalJournal(journal,[p,{...c,revision:'replacement'}]),/target changed/);
 const added=record(group('demo.new',{parent:parent.id}),'static');
 assert.throws(()=>reconcileRemovalJournal(journal,[...records,added]),/scope changed/);
 assert.throws(()=>validateRemovalJournal({...journal,steps:[...journal.steps].reverse()}),/integrity/);
});
test('persistent journal supports restart, compare-and-swap checkpoint and explicit completion',async()=>{
 const home=await mkdtemp(join(tmpdir(),'lifeos-removal-')),root=join(home,'journal');
 try{
  const {journal}=prepareRemovalJournal(records,parent.id),store=new RemovalJournalStore(root);
  await store.begin(journal);
  const restarted=new RemovalJournalStore(root);
  assert.deepEqual(await restarted.current(),journal);
  await assert.rejects(restarted.begin(journal),/existing/);
  await assert.rejects(restarted.clearCompleted(journal.planHash),/incomplete/);
  const first=reconcileRemovalJournal(journal,[p]).journal;
  await restarted.checkpoint(first,0);
  await assert.rejects(store.checkpoint(first,0),/stale/);
  const second=reconcileRemovalJournal(first,[]).journal;
  await store.checkpoint(second,1);await restarted.clearCompleted(journal.planHash);
  assert.equal(await store.current(),null);
  await writeFile(join(root,'removal.json'),'corrupt');
  await assert.rejects(store.current());
  await rm(join(root,'removal.json'));await symlink(join(home,'missing'),join(root,'removal.json'));
  await assert.rejects(store.current(),/unsafe/);
 }finally{await rm(home,{recursive:true,force:true});}
});
