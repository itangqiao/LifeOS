import { managedApprovalStatus } from './managed-approval.ts';
import { parseManifest } from '../../packages/plugin-sdk/src/index.ts';
import { planCatalogActivation } from './catalog-activation.ts';
import type { CatalogWriteRecord } from './catalog-write-plan.ts';
import { managedRevision,type ManagedTool } from './managed-registry.ts';
import type { ApprovalRecord } from './runtime-approvals.ts';

/** Internal guard. Caller holds registry/approval locks and has checked unresolved
 * receipts; it marks only the target ready, never unrelated managed records.
 * The execution adapter must still recheck approval and receipts under its locks.
 */
export function assertManagedCatalogAdmission(catalog:readonly CatalogWriteRecord[],r:ManagedTool,a:ApprovalRecord){
 if(managedApprovalStatus(r,a)!=='matched')throw Error('matching active operator approval required');
 const revision=managedRevision(r),target=catalog.find(x=>x.manifest.id===r.manifest.id);
 if(!target||target.source!=='managed'||target.revision!==revision||target.desiredEnabled!==r.enabled||
   JSON.stringify(parseManifest(target.manifest))!==JSON.stringify(parseManifest(r.manifest)))throw Error('stale managed catalog admission');
 return planCatalogActivation(catalog.map(x=>x.manifest.id===r.manifest.id?{...x,admission:'ready' as const}:x),
  {id:r.manifest.id,enabled:true,revision});
}
