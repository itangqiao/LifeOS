/** Minimal Linux daemon prerequisites for managed offline tools, not a complete security audit. */
export function assertDaemonBaseline(raw:unknown){
 const d=raw as Record<string,unknown>;
 const required={OSType:'linux',CgroupVersion:'2',MemoryLimit:true,SwapLimit:true,PidsLimit:true,CpuCfsQuota:true};
 const failed=Object.entries(required).filter(([k,v])=>d?.[k]!==v).map(([k])=>k);
 if(failed.length)throw Error('managed tools require Linux cgroup v2 and resource controls; failed checks: '+failed.join(', '));
 if(!Array.isArray(d.SecurityOptions)||!d.SecurityOptions.some(s=>s==='name=seccomp,profile=builtin'||s==='name=seccomp,profile=default'))
  throw Error('managed tools require the default daemon seccomp profile');
}
