import {resolve} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {readManagedCatalogPeer} from './managed-registry.ts';
import {assertSupportedCatalog} from './catalog-write-plan.ts';
import type {CatalogActivationRecord} from './catalog-activation.ts';
import type {ResourceEvidenceProvider} from './kernel-resource-grants.ts';
import {PersistentResourceAuthority} from './kernel-resource-grants.ts';

/** Bind the existing local registries to the internal resource authority.
 * Current managed receipt parser accepts only isolated offline profiles. Neither an
 * enabled receipt, a pending offline run nor an approved image proves that a
 * database service is ready. Until an authorized database service profile and authoritative
 * runtime lease exist, this adapter deliberately never grants data access.
 * Caller supplies operator-controlled roots; no client-selected filesystem.
 * PersistentResourceAuthority holds the common catalog lock on every call. */
export function offlineResourceEvidence(staticRoot:string,managedRoot:string):ResourceEvidenceProvider{
 const statics=new FilesystemSupervisor(resolve(staticRoot),resolve(managedRoot));
 const peer=resolve(managedRoot);
 return async principal=>{
  const catalog:CatalogActivationRecord[]=[
   ...await statics.catalogWriteRecords(),
   ...(await readManagedCatalogPeer(peer)).map(r=>({...r,admission:'blocked' as const}))
  ];
  assertSupportedCatalog(catalog);
  const current=catalog.find(r=>r.source==='managed'&&r.manifest.id===principal.pluginId);
  if(!current)throw Error('managed installation not found');
  const installationId=current.revision.split(':')[0];
  if(installationId!==principal.installationId)throw Error('stale resource installation instance');
  // Conservative barrier: no supported database runtime profile, therefore
  // no positive liveness/admission evidence and no grant issuance.
  return {catalog,installationId,runtimeReady:false,draining:true};
 };
}
export function localOfflineResourceAuthority(staticRoot:string,managedRoot:string){
 return new PersistentResourceAuthority(staticRoot,offlineResourceEvidence(staticRoot,managedRoot));
}
