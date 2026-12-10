import { resourceIdentity } from '../../packages/plugin-sdk/src/index.ts';
import { validatedCatalogOrder,type CatalogWriteRecord } from './catalog-write-plan.ts';

export type OwnedResource={identity:string;owner:string;kind:string;retention:'runtime'|'business';disposition:'remove-runtime'|'retain-business'|'explicit-purge-required'};
/** Logical declaration inventory. No physical path, database name or deletion
 * authority can be derived from an SDK resource key. Shared OCI images and
 * audit records are deliberately outside per-plugin ownership. */
export function planOwnedResources(records:readonly CatalogWriteRecord[],affected:readonly string[],data:'keep'|'purge'):OwnedResource[]{
 if(data!=='keep'&&data!=='purge')throw Error('explicit data decision required');
 const ordered=validatedCatalogOrder(records),byId=new Map(ordered.map(m=>[m.id,m]));
 if(new Set(affected).size!==affected.length)throw Error('duplicate resource owner');
 return affected.flatMap(id=>{
  const m=byId.get(id);if(!m)throw Error('unknown resource owner: '+id);
  return m.resources.map(r=>({identity:resourceIdentity(id,r),owner:id,kind:r.kind,retention:r.retention,
   disposition:r.retention==='runtime'?'remove-runtime':data==='keep'?'retain-business':'explicit-purge-required'} as OwnedResource));
 });
}
