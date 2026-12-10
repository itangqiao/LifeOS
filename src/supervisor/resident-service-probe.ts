/** First fixed service transport adapter. No user-controlled command, host,
 * port, payload or container executable. The operator's pinned image approval
 * and the resident authority check are enforced by the calling kernel. */
import type { DockerCommand } from './oci-adapter.ts';
const supportedImage=/^docker\.io\/library\/memcached@sha256:[a-f0-9]{64}$/;
const container=/^[a-f0-9]{64}$/;
export function assertSupportedServiceProbe(image:string){
 if(!supportedImage.test(image))throw Error('no approved fixed probe adapter for service image');
}
export async function probeMemcachedVersion(command:DockerCommand,image:string,id:string){
 assertSupportedServiceProbe(image);
 if(!container.test(id))throw Error('invalid service container identity');
 // The approved image's BusyBox connects only inside its own isolated
 // network namespace. The fixed protocol requests version then closes.
 // Both the in-container and host-side time/output bounds apply.
 const reply=await command(['exec','-i','--user=65532:65532',id,'/bin/busybox','timeout','-s','KILL','4','/bin/busybox','nc','-w','2','127.0.0.1','11211'],7000,1024,Buffer.from('version\r\nquit\r\n','ascii'));
 if(reply.code!==0||reply.stderr||reply.stdout.length>128)throw Error('service protocol probe failed');
 const match=/^VERSION ([0-9][0-9A-Za-z.+_-]{0,63})\r\n$/.exec(reply.stdout);
 if(!match)throw Error('invalid service protocol response');
 return {adapter:'memcached-version-v1' as const,version:match[1]};
}
