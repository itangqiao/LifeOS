import test from 'node:test';
import assert from 'node:assert/strict';
import {repairAction,repairDecision} from '../src/server/http/builtin-ui-repair.ts';
import {policy} from '../src/builtin-ui/policy.ts';
import {RequestError} from '../src/supervisor/web-policy.ts';

const origin='http://127.0.0.1:3100',url=origin+'/api/plugins?action='+repairAction;
const headers={origin,host:'127.0.0.1:3100','sec-fetch-site':'same-origin','content-type':'application/json'};
const data={id:policy.id,activationRevision:'a'.repeat(64)};
const post=(value:unknown,extra={},suffix='')=>new Request(url+suffix,{
  method:'POST',headers:{...headers,...extra},body:JSON.stringify(value)
});
const probe=url+'&'+new URLSearchParams(data);
const reject=(req:Request,status:number)=>assert.rejects(repairDecision(req),e=>e instanceof RequestError&&e.status===status);
test('repair is an explicit same-origin operation; status and activation stay separate',async()=>{
  assert.deepEqual(await repairDecision(post(data)),data);
  assert.deepEqual(await repairDecision(new Request(probe,{headers})),data);
  assert.equal(await repairDecision(new Request(origin+'/api/plugins?action=activate')),null);
  await reject(post(data,{origin:'https://example.com'}),403);
  await reject(new Request(probe,{headers:{...headers,'sec-fetch-site':'cross-site'}}),403);
  await reject(post(data,{'sec-fetch-site':'none'}),403);
  await reject(post(data,{'content-type':'text/plain'}),415);
  await reject(post('x'.repeat(1025)),413);
});
test('repair accepts exactly one pinned identity and revision, no selectors',async()=>{
  for(const body of [null,[],{}, {...data,id:'fixture.other'},{...data,activationRevision:'old'},
     {...data,path:'ignored'},{...data,action:'activate'},{...data,program:'ignored'}])
    await reject(post(body),400);
  await reject(post(data,{},'&action=install'),400);
  await reject(new Request(probe+'&id=other',{headers}),400);
  await reject(new Request(url,{headers}),400);
});
