import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readWorkspace,mutateWorkspace,OperationReuse,WorkspaceUnavailable} from '../plugins/webdeck/server/repository.ts';
import {InvalidWorkspace} from '../plugins/webdeck/core/model.ts';
const {Client}=createRequire(join(process.env.LIFEOS_PG_TEST_TOOLS,'package.json'))('pg');
const port=Number(process.argv[2]);assert.ok(port>0&&port<65536);
const config={host:'127.0.0.1',port,database:'webdeck',user:'webdeck_runtime',password:'webdeck-runtime-ci-fixture'};
const db=()=>({database:'webdeck',connect:async()=>{const c=new Client(config);await c.connect();return {query:(sql,values)=>c.query(sql,values),close:()=>c.end()};}});
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const A=id(100),B=id(200);
const sample=(name='Home')=>({boards:[{id:id(1),name,position:0}],folders:[{id:id(2),boardId:id(1),parentId:null,name:'Work',position:0},{id:id(3),boardId:id(1),parentId:id(2),name:'Nested',position:0}],bookmarks:[{id:id(4),boardId:id(1),folderId:id(3),title:'LAN',url:'http://127.0.0.1:3002/',position:0,width:3,height:2}]});
const m=(op,base,workspace)=>({operationId:id(op),baseRevision:base,workspace});
if(process.argv[3]==='ready'){const c=new Client({...config,connectionTimeoutMillis:1000});try{await c.connect();assert.equal((await c.query('SELECT 1 AS ready')).rows[0].ready,1);}finally{await c.end().catch(()=>{});}}
else if(process.argv[3]==='verify'){const a=await readWorkspace(db(),A),b=await readWorkspace(db(),B);assert.equal(a.revision,2);assert.equal(a.workspace.bookmarks[0].width,3);assert.equal(a.workspace.bookmarks[0].height,2);assert.ok(['Laptop','Desktop'].includes(a.workspace.boards[0].name));assert.equal(b.revision,1);assert.equal(b.workspace.boards[0].name,'Other');console.log('Persistent data and owner isolation after restart/restore passed');}
else{
 const a=db(),b=db();assert.deepEqual(await readWorkspace(a,A),{revision:0,workspace:{boards:[],folders:[],bookmarks:[]}});
 assert.deepEqual(await mutateWorkspace(a,A,m(10,0,sample())),{status:'committed',revision:1});
 assert.equal((await readWorkspace(b,A)).workspace.bookmarks[0].title,'LAN');
 assert.deepEqual(await mutateWorkspace(b,A,m(10,0,sample())),{status:'replayed',revision:1});
 await assert.rejects(mutateWorkspace(b,A,m(10,0,sample('changed'))),OperationReuse);
 const results=await Promise.all([mutateWorkspace(a,A,m(11,1,sample('Laptop'))),mutateWorkspace(b,A,m(12,1,sample('Desktop')))]);
 assert.deepEqual(results.map(x=>x.status).sort(),['committed','conflict']);assert.ok(results.every(x=>x.revision===2));
 await mutateWorkspace(b,B,m(13,0,sample('Other')));assert.equal((await readWorkspace(a,B)).workspace.boards[0].name,'Other');
 await assert.rejects(readWorkspace(a,id(999)),WorkspaceUnavailable);
 const bad=sample();bad.bookmarks[0].url='javascript:alert(1)';await assert.rejects(mutateWorkspace(a,A,m(14,2,bad)),InvalidWorkspace);assert.equal((await readWorkspace(b,A)).revision,2);
 const c=new Client(config);await c.connect();try{
  assert.equal((await c.query('SELECT * FROM webdeck.board')).rowCount,0);
  await c.query('BEGIN');await c.query("SELECT set_config('webdeck.owner_id',$1,true)",[A]);
  assert.equal((await c.query('SELECT * FROM webdeck.board WHERE owner_id=$1',[B])).rowCount,0);
  await assert.rejects(c.query('INSERT INTO webdeck.board(owner_id,id,name,position) VALUES($1,$2,$3,0)',[B,id(20),'injected']),e=>e.code==='42501');await c.query('ROLLBACK');
  await assert.rejects(c.query('CREATE TABLE webdeck.unauthorized(x int)'),e=>e.code==='42501');
  await assert.rejects(c.query('SELECT * FROM foreign_data.secret'),e=>e.code==='42501');
  assert.equal((await c.query('SELECT * FROM webdeck.board')).rowCount,0);
 }finally{await c.end();}
 // Inject a DB failure inside real transaction after deletion and insert; rollback must preserve revision and data.
 const before=await readWorkspace(a,A);
 const broken={database:'webdeck',connect:async()=>{const s=await a.connect();return {close:()=>s.close(),query:async(sql,values)=>{if(sql.startsWith('UPDATE webdeck.workspace'))await s.query('SELECT 1/0');return s.query(sql,values);}};}};
 await assert.rejects(mutateWorkspace(broken,A,m(15,2,sample('Rolled back'))),e=>e.code==='22012');assert.deepEqual(await readWorkspace(a,A),before);
 console.log('Real PG17 two clients, nested data, CAS conflict, idempotency, owner RLS, role isolation, input rejection and rollback passed');
}
