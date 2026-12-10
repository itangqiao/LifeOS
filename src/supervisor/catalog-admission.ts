import { createHash } from 'node:crypto';
import { parseManifest } from '../../packages/plugin-sdk/src/index.ts';
import { planCatalogActivation } from './catalog-activation.ts';
import type { CatalogWriteRecord } from './catalog-write-plan.ts';
import type { ManagedTool } from './managed-registry.ts';
import type { ApprovalRecord } from './runtime-approvals.ts';

/** Internal guard. Caller holds registry/approval locks and has checked unresolved
 * receipts; it marks only the target ready, never unrelated managed records.
 * The execution adapter must still recheck approval and receipts under its locks.
 */
export function assertManagedCatalogAdmission(catalog:readonly CatalogWriteRecord[],r:ManagedTool,a:ApprovalRecord){
 const manifestHash=createHash('sha256').update(JSON.stringify(parseManifest(r.manifest))).digest('hex');
 if(a.state!=='approved'||a.approvalId!==r.approvalId||a.manifestHash!==manifestHash||
  a.approval.pluginId!==r.manifest.id||a.approval.version!==r.manifest.version||
  a.approval.image!==r.approval.image||a.approval.profile!==r.approval.profile)throw Error('matching active operator approval required');
 const revision=r.installationId+':'+r.stateVersion,target=catalog.find(x=>x.manifest.id===r.manifest.id);
 if(!target||target.source!=='managed'||target.revision!==revision||target.desiredEnabled!==r.enabled||
   JSON.stringify(parseManifest(target.manifest))!==JSON.stringify(parseManifest(r.manifest)))throw Error('stale managed catalog admission');
 return planCatalogActivation(catalog.map(x=>x.manifest.id===r.manifest.id?{...x,admission:'ready' as const}:x),
  {id:r.manifest.id,enabled:true,revision});
}
