/** Minimal Linux daemon prerequisites for managed offline tools, not a complete security audit. */
export function assertDaemonBaseline(raw:unknown){
 const d=raw as Record<string,unknown>;
 if(!d||d.OSType!=='linux'||d.CgroupVersion!=='2'||d.MemoryLimit!==true||d.SwapLimit!==true||d.PidsLimit!==true||d.CPUCfsQuota!==true)
  throw Error('managed tools require Linux cgroup v2 with memory, swap, PID and CPU quota support');
 if(!Array.isArray(d.SecurityOptions)||!d.SecurityOptions.some(s=>s==='name=seccomp,profile=builtin'||s==='name=seccomp,profile=default'))
  throw Error('managed tools require the default daemon seccomp profile');
}
