import {createHash} from 'node:crypto';
import type {PluginManifest} from '../../packages/plugin-sdk/src/index.ts';
import {builtinPipe} from './builtin-pipe.mjs';

// Only this reviewed release has a read/write agreement. Never infer one
// from a package version, a matching digest alone, or a restored sidecar.
const agreement={id:builtinPipe.id,version:'0.1.0',
 digest:'a2bdc4d7db60fa86e11929daf689827153791ec0500a1a5e03dfaed652cd21ff',
 read:1,write:1,resources:['file:notes']} as const;

// This host-owned file lives beside the installed receipt, never in business/
// or in the executable payload. It cannot mint a runtime or change an owner.
export function releaseDataBinding(m:PluginManifest,installation:string,ownerSignature:string){
 const resources=m.resources.filter(r=>r.retention==='business').map(r=>r.kind+':'+r.key).sort();
 const schema=1;
 if(m.id!==agreement.id||m.version!==agreement.version||builtinPipe.version!==agreement.version||
    builtinPipe.digest!==agreement.digest||schema!==agreement.read||schema!==agreement.write||
    JSON.stringify(resources)!==JSON.stringify(agreement.resources)||
    ownerSignature!==JSON.stringify({id:m.id,version:m.version,resources}))
   throw Error('incompatible data release');
 return {format:1,data:{id:m.id,schema,resources},
   release:{installation,version:m.version,digest:agreement.digest},
   ownerSha256:createHash('sha256').update(ownerSignature).digest('hex')};
}
