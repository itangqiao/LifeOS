import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { platform } from 'node:os';
import type { Result } from './diagnostics.ts';
export const TRACE_TOOLS=['nexttrace','mtr'] as const;
export type TraceTool=typeof TRACE_TOOLS[number];
export type ToolEvidence={tool:TraceTool;result:Result<{version:string}>};
const run=promisify(execFile);
export function parseToolVersion(tool:TraceTool,output:string):string{
 const line=output.slice(0,8192).split(/\r?\n/).find(s=>new RegExp('^\\s*'+tool+'(?:\\s|:|$)','i').test(s));
 const version=line?.match(/\bv?\d+\.\d+(?:\.\d+)?(?:[-+][A-Za-z0-9.\-]+)?\b/)?.[0];
 if(!version||version.length>48)throw Object.assign(Error('unrecognized version'),{code:'VERSION_UNRECOGNIZED'});
 return version;
}
export async function inspectTraceTool(tool:TraceTool):Promise<Result<{version:string}>>{
 if(!TRACE_TOOLS.includes(tool))throw Error('unknown trace tool');
 if(!['linux','darwin'].includes(platform()))return {status:'unavailable',reason:'PLATFORM_UNSUPPORTED',elapsedMs:0};
 const start=performance.now();
 try{
  const {stdout,stderr}=await run(tool,['--version'],{encoding:'utf8',timeout:3000,maxBuffer:8192,
   env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin:/opt/homebrew/sbin:/usr/local/bin:/usr/local/sbin',LC_ALL:'C',NODE_ENV:'production'}});
  return {status:'ok',value:{version:parseToolVersion(tool,stdout+'\n'+stderr)},elapsedMs:Math.round(performance.now()-start)};
 }catch(error){
  const code=(error as {code?:unknown}|null)?.code;
  const reason=typeof code==='string'&&/^[A-Z][A-Z0-9_]{0,49}$/.test(code)?code:'VERSION_CHECK_FAILED';
  return {status:code==='ENOENT'?'unavailable':'failed',reason,elapsedMs:Math.round(performance.now()-start)};
 }
}
export async function inspectTraceTools(inspect=inspectTraceTool):Promise<ToolEvidence[]>{
 return Promise.all(TRACE_TOOLS.map(async tool=>({tool,result:await inspect(tool)})));
}
