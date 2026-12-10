import { createHash } from 'node:crypto';
import { parseManifest } from '../../packages/plugin-sdk/src/index.ts';

/** Operator-side approval, separate from the uploaded manifest. This module plans only. */
export type RuntimeApproval = {pluginId:string;version:string;image:string;profile:'offline-tool-v1'|'offline-service-v1'};
export type RuntimePlan = {profile:RuntimeApproval['profile'];pluginId:string;version:string;image:string;containerName:string;args:readonly string[]};
const imagePattern=/^[a-z0-9]+(?:[.-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)+@sha256:[a-f0-9]{64}$/;

export function planOfflineRuntime(manifest:unknown,approval:unknown):RuntimePlan{
 const m=parseManifest(manifest);
 if(m.kind!=='tool'&&m.kind!=='service')throw Error('runtime requires a tool or service manifest');
 if(m.entrypoints.ui)throw Error('offline profile does not serve plugin UI');
 if(m.capabilities.length)throw Error('offline profile grants no kernel capabilities');
 if(m.resources.some(r=>r.kind!=='process'||r.retention!=='runtime')||m.resources.length>1)throw Error('offline profile supports at most one runtime process resource');
 if(!approval||typeof approval!=='object'||Array.isArray(approval)||
    (Object.getPrototypeOf(approval)!==Object.prototype&&Object.getPrototypeOf(approval)!==null))throw Error('operator approval required');
 const a=approval as Record<string,unknown>;
 if(Object.keys(a).length!==4||Object.keys(a).some(k=>!['pluginId','version','image','profile'].includes(k))||
    a.pluginId!==m.id||a.version!==m.version||(a.profile!=='offline-tool-v1'&&a.profile!=='offline-service-v1'))throw Error('approval must match exact plugin ID, version and profile');
 if(a.profile==='offline-service-v1'&&(m.kind!=='service'||!m.id.startsWith('managed.')))throw Error('service approval requires a managed service');
 if(typeof a.image!=='string'||a.image.length>512||a.image!==a.image.trim()||!imagePattern.test(a.image))throw Error('approved image must be a digest-pinned repository reference');
 const image=a.image;
 const containerName='lifeos-offline-'+createHash('sha256').update(m.id).digest('hex').slice(0,32);
 // Only fixed arguments from this policy and the validated approved image.
 // No shell, user flags, host mounts, published ports, or runtime command overrides.
 const args=['run','--rm','--pull=never','--name='+containerName,'--label=lifeos.plugin='+m.id,
  '--network=none','--ipc=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges',
  '--user=65532:65532','--pids-limit=64','--memory=128m','--memory-swap=128m','--cpus=0.5',
  '--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=16m','--init',image];
 return {profile:a.profile,pluginId:m.id,version:m.version,image,containerName,args:Object.freeze(args)};
}
