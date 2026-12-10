import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curlArgs,parseCurlOutput,collectQuality,type Path,type CurlEvidence } from '../plugins/network-diagnostics/src/curl-evidence.ts';
import { collectNetwork,type Result } from '../plugins/network-diagnostics/src/diagnostics.ts';
const meta='\nLIFEOS_CURL_V1 200 0.010 0.020 0.030\n';
test('curl is constrained to fixed TLS target, explicit loopback proxy and pinned DNS IP',()=>{
 const direct=curlArgs({kind:'direct',address:'2001:db8::1'},true);
 assert.equal(direct[0],'-q');assert.ok(direct.includes('--ipv6'));assert.ok(direct.includes('www.cloudflare.com:443:[2001:db8::1]'));
 assert.equal(direct[direct.indexOf('--proxy')+1],'');assert.equal(direct[direct.indexOf('--noproxy')+1],'*');
 const socks=curlArgs({kind:'socks5h',port:7891},false);
 assert.ok(socks.includes('socks5h://127.0.0.1:7891'));assert.ok(socks.includes('--head'));assert.equal(socks.at(-1),'https://www.cloudflare.com/');
 const http=curlArgs({kind:'http',port:7890},true);assert.ok(http.includes('http://127.0.0.1:7890'));assert.equal(http.at(-1),'https://www.cloudflare.com/cdn-cgi/trace');
 for(const p of [0,65536,1.5])assert.throws(()=>curlArgs({kind:'http',port:p},true));
 assert.throws(()=>curlArgs({kind:'direct',address:'evil.example'},true));
 assert.ok(![...direct,...socks,...http].includes('--insecure'));
});
test('trace parser retains only validated address, colo and bounded timing',()=>{
 assert.deepEqual(parseCurlOutput('ip=2001:db8::1\ncolo=HKG\nprivate=secret\n'+meta,true),{httpStatus:200,connectMs:10,tlsMs:20,totalMs:30,observed:{ip:'2001:db8::1',family:6,colo:'HKG'}});
 assert.equal(parseCurlOutput(meta,false).observed,undefined);
 for(const raw of ['ip=bad\n'+meta,'ip=192.0.2.1\nip=192.0.2.2\n'+meta,'ip=192.0.2.1\n'+meta.replace('200','302'),'x'.repeat(9000)+meta,'ip=192.0.2.1\n'+meta.replace('0.030','0.001')])assert.throws(()=>parseCurlOutput(raw,true));
});
test('optional quality requests respect explicit consent and preserve independent DNS failure',async()=>{
 const report=await collectNetwork(undefined,{
  resolve:async f=>{if(f===6)throw Error('missing');return ['192.0.2.1'];},
  tls:async address=>({address}),gateways:async()=>({status:'ok',value:[],elapsedMs:0}),
 });
 const calls:{path:Path;egress:boolean}[]=[];
 const measure=async(path:Path,egress:boolean):Promise<Result<CurlEvidence>>=>{
  calls.push({path,egress});return {status:'ok',value:{httpStatus:200,connectMs:1,tlsMs:2,totalMs:3},elapsedMs:3};
 };
 assert.deepEqual(await collectQuality(report,{egress:false,httpPort:7890},measure),[]);
 assert.equal(calls.length,0);
 await collectQuality(report,{egress:false,socksPort:7891},measure);
 assert.deepEqual(calls,[{path:{kind:'socks5h',port:7891},egress:false}]);
 calls.length=0;
 const result=await collectQuality(report,{egress:true,httpPort:7890,socksPort:7891},measure);
 assert.equal(result.length,4);assert.equal(result[1].result.status,'unavailable');
 assert.deepEqual(calls.map(c=>c.path.kind),['direct','http','socks5h']);
 assert.ok(calls.every(c=>c.egress));
});
