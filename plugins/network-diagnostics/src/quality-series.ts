import { QUALITY_TARGETS,measureCurl,type Path,type QualityTarget,type CurlEvidence } from './curl-evidence.ts';
import type { Result } from './diagnostics.ts';
export type SampleSummary={attempted:number;successful:number;failed:number;unavailable:number;successRate:number|null;minMs:number|null;medianMs:number|null;maxMs:number|null;spreadMs:number|null};
export type SeriesRow={target:QualityTarget;path:string;samples:Result<CurlEvidence>[];summary:SampleSummary};
export function validateSampleCount(count:number):number{
 if(!Number.isInteger(count)||count<2||count>5)throw Error('quality samples must be an integer from 2 to 5');
 return count;
}
export function summarize(samples:readonly Result<CurlEvidence>[]):SampleSummary{
 const values=samples.flatMap(s=>s.status==='ok'?[s.value.totalMs]:[]).sort((a,b)=>a-b);
 const successful=values.length,failed=samples.filter(s=>s.status==='failed').length,unavailable=samples.length-successful-failed;
 const measured=successful+failed;
 const minMs=values[0]??null,maxMs=values.at(-1)??null;
 const medianMs=successful===0?null:successful%2?values[Math.floor(successful/2)]:(values[successful/2-1]+values[successful/2])/2;
 return {attempted:samples.length,successful,failed,unavailable,successRate:measured?Math.round(successful/measured*1000)/10:null,minMs,medianMs,maxMs,spreadMs:successful>=2?maxMs!-minMs!:null};
}
/** Explicit opt-in. Up to 60 independent HEAD requests; at most four concurrent requests.
 * No retries, redirects, credential collection or persistent history. */
export async function collectSeries(count:number,httpPort?:number,socksPort?:number,measure=measureCurl):Promise<SeriesRow[]>{
 validateSampleCount(count);
 const paths:{label:string;path:Path}[]=[{label:'IPv4 直连',path:{kind:'family',family:4}},{label:'IPv6 直连',path:{kind:'family',family:6}}];
 if(httpPort!==undefined)paths.push({label:'HTTP 代理',path:{kind:'http',port:httpPort}});
 if(socksPort!==undefined)paths.push({label:'SOCKS5h 代理',path:{kind:'socks5h',port:socksPort}});
 const rows:SeriesRow[]=[];
 for(const target of QUALITY_TARGETS){
  const results=paths.map(()=>[] as Result<CurlEvidence>[]);
  for(let sample=0;sample<count;sample++){
   const batch=await Promise.all(paths.map(p=>measure(p.path,false,target)));
   batch.forEach((result,index)=>results[index].push(result));
  }
  paths.forEach((p,index)=>rows.push({target,path:p.label,samples:results[index],summary:summarize(results[index])}));
 }
 return rows;
}
