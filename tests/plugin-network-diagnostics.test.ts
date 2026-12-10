import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { collectNetwork,parseLinuxRoutes,parseMacRoute,proxyVariableNames,proxyConnect,validateProxyPort,TARGET,type Probes } from '../plugins/network-diagnostics/src/diagnostics.ts';
import { renderReport,buildNetworkPackage } from '../plugins/network-diagnostics/src/report.ts';
import { FilesystemSupervisor } from '../src/supervisor/filesystem.ts';
const manifest=JSON.parse(await readFile(new URL('../plugins/network-diagnostics/manifest.json',import.meta.url),'utf8'));
const fixture:Probes={
 resolve:async family=>family===4?['192.0.2.1','2001:db8::1']:['2001:db8::1'],
 tls:async address=>({address}),
 proxy:async port=>({port,statusCode:200}),
 gateways:async()=>({status:'ok',value:[{family:4,gateway:'192.0.2.254',interface:'eth0'}],elapsedMs:1}),
};
test('family-specific DNS and TLS evidence; no proxy unless explicitly requested',async()=>{
 let calls=0;
 const r=await collectNetwork(undefined,{...fixture,proxy:async port=>{calls++;return {port,statusCode:200};}});
 assert.equal(calls,0);assert.equal(r.proxy.status,'unavailable');
 assert.deepEqual(r.families.map(f=>f.dns.status==='ok'?f.dns.value:[]),[['192.0.2.1'],['2001:db8::1']]);
 assert.ok(r.families.every(f=>f.tls.status==='ok'));
 assert.equal(r.target,TARGET);
});
test('DNS failure leaves TLS unconfirmed and preserves other family evidence',async()=>{
 const calls:string[]=[];
 const r=await collectNetwork(7890,{...fixture,resolve:async f=>{if(f===6)throw Object.assign(Error('secret'),{code:'ENODATA'});return ['192.0.2.1'];},tls:async address=>{calls.push(address);return {address};}});
 assert.deepEqual(calls,['192.0.2.1']);assert.equal(r.families[1].dns.status,'failed');
 assert.equal(r.families[1].tls.status,'unavailable');assert.equal(r.proxy.status,'ok');
 assert.doesNotMatch(renderReport(r),/secret/);
});
test('gateway parsers and proxy credentials are bounded to structured evidence',()=>{
 assert.deepEqual(parseLinuxRoutes('[{"dst":"default","gateway":"192.0.2.1","dev":"eth0"}]',4),[{family:4,gateway:'192.0.2.1',interface:'eth0'}]);
 assert.deepEqual(parseMacRoute(' gateway: fe80::1%en0\n interface: en0',6),[{family:6,gateway:'fe80::1%en0',interface:'en0'}]);
 assert.deepEqual(proxyVariableNames({HTTPS_PROXY:'http://user:secret@localhost:3128',OTHER:'secret'}),['HTTPS_PROXY']);
 for(const p of [0,65536,1.2,NaN])assert.throws(()=>validateProxyPort(p));
});
test('explicit local proxy tests CONNECT acceptance and refusal with no credentials',async()=>{
 let status=200;
 const server=createServer();
 server.on('connect',(req,socket)=>{
  assert.equal(req.url,TARGET+':443');assert.equal(req.headers['proxy-authorization'],undefined);
  socket.end('HTTP/1.1 '+status+' Test\r\n\r\n');
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const addr=server.address();assert.ok(addr&&typeof addr!=='string');
  assert.deepEqual(await proxyConnect(addr.port),{port:addr.port,statusCode:200});
  status=407;await assert.rejects(proxyConnect(addr.port),{code:'PROXY_HTTP_407'});
 }finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});
test('report escapes local values and packages into existing static plugin lifecycle',async()=>{
 const report=await collectNetwork(undefined,fixture);
 report.interfaces=[{name:'<script>bad</script>',family:4,address:'192.0.2.1',cidr:null,internal:false}];
 const html=renderReport(report);assert.match(html,/&lt;script&gt;bad/);assert.doesNotMatch(html,/<script>/);
 const root=await mkdtemp(join(tmpdir(),'lifeos-network-'));
 try{
  const manager=new FilesystemSupervisor(root),pkg=buildNetworkPackage(report,manifest);
  await manager.install(Buffer.from(JSON.stringify(pkg)));let state=await manager.status();
  assert.equal(state.statuses[0].desiredEnabled,false);
  state=await manager.setEnabled('network.diagnostics',true,state.token);
  assert.match((await manager.preview('network.diagnostics')).html,/网络诊断中心/);
  await manager.setEnabled('network.diagnostics',false,state.token);
  const plan=await manager.plan('network.diagnostics');
  assert.deepEqual((await manager.uninstall('network.diagnostics',{token:plan.token,data:'keep'})).removed,['network.diagnostics']);
  assert.deepEqual(await manager.list(),[]);
 }finally{await rm(root,{recursive:true,force:true});}
});
