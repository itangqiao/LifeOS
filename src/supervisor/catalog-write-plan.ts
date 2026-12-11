import { createHash } from 'node:crypto';
import { parseManifest, validateManifestSet, type PluginManifest } from '../../packages/plugin-sdk/src/index.ts';

type Registry = 'static' | 'managed';
export type CatalogWriteRecord = {
 manifest: PluginManifest;
 source: Registry;
 // Opaque installation/state revision supplied by the owning registry.
 revision: string;
 desiredEnabled: boolean;
};
export type CatalogWriteRequest =
 | { action: 'install'; source: Registry; manifest: PluginManifest }
 | { action: 'replace'; id: string; manifest: PluginManifest }
 | { action: 'uninstall'; id: string };

export function validatedCatalogOrder(records: readonly CatalogWriteRecord[]) {
 for(const r of records){
  if((r.source!=='static'&&r.source!=='managed')||typeof r.revision!=='string'||!r.revision.trim()||
   typeof r.desiredEnabled!=='boolean')throw Error('invalid registry revision or state');
 }
 if(records.length>200)throw Error('unified catalog exceeds 200 installed plugins');
 return validateManifestSet([...records].sort((a,b)=>a.manifest.id<b.manifest.id?-1:a.manifest.id>b.manifest.id?1:0).map(r=>r.manifest));
}
function digest(value: unknown) {
 return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

/**
 * Internal graph-only preflight for a future coordinator.
 * The caller must acquire the authoritative registry locks, read revisions,
 * and separately enforce runtime admission, resources, and data confirmation.
 * A matching plan token alone never grants permission to mutate a registry.
 */
export function planCatalogWrite(records: readonly CatalogWriteRecord[], request: CatalogWriteRequest) {
 const current=validatedCatalogOrder(records);
 const byId=new Map(records.map(r=>[r.manifest.id,r]));
 const snapshot=current.map(manifest=>{
  const {source,revision,desiredEnabled}=byId.get(manifest.id)!;
  return {manifest,source,revision,desiredEnabled};
 });
 let next=current, affected:string[], normalized:CatalogWriteRequest;
 if(request.action==='install'){
  const manifest=parseManifest(request.manifest);
  if(request.source!=='static'&&request.source!=='managed')throw Error('invalid registry source');
  if(byId.has(manifest.id))throw Error('plugin already installed: '+manifest.id);
  if(current.length>=200)throw Error('unified catalog exceeds 200 installed plugins');
  next=validateManifestSet([...current,manifest]);
  affected=[manifest.id];
  normalized={action:'install',source:request.source,manifest};
 }else if(request.action==='replace'){
  const manifest=parseManifest(request.manifest);
  if(!byId.has(request.id))throw Error('plugin not installed: '+request.id);
  if(manifest.id!==request.id)throw Error('replacement plugin ID must match');
  next=validateManifestSet(current.map(m=>m.id===request.id?manifest:m));
  affected=[request.id];
  normalized={action:'replace',id:request.id,manifest};
 }else if(request.action==='uninstall'){
  if(!byId.has(request.id))throw Error('plugin not installed: '+request.id);
  const removed=new Set([request.id]);
  // SDK order guarantees that parents precede their descendants.
  for(const m of current)if(m.parent&&removed.has(m.parent))removed.add(m.id);
  const blockers=current.filter(m=>!removed.has(m.id)&&m.dependencies.some(d=>removed.has(d.id))).map(m=>m.id);
  if(blockers.length)throw Error('dependent plugins block uninstall: '+blockers.join(', '));
  next=validateManifestSet(current.filter(m=>!removed.has(m.id)));
  affected=current.filter(m=>removed.has(m.id)).reverse().map(m=>m.id);
  normalized={action:'uninstall',id:request.id};
 }else{
  throw Error('unsupported catalog write action');
 }
 return {
  request:normalized,
  affected,
  activationOrder:next.map(m=>m.id),
  token:digest({schema:1,snapshot,request:normalized})
 };
}

/** Recompute against freshly read records under the future coordinator's locks. */
export function assertCatalogWriteCurrent(records: readonly CatalogWriteRecord[], request: CatalogWriteRequest, token: string) {
 const plan=planCatalogWrite(records,request);
 if(plan.token!==token)throw Error('stale catalog write plan');
 return plan;
}

/** First supported mixed profile: managed offline tool leaves under a static
 * parent. Static readers still resolve a static-only graph. Other cross-store
 * edges and managed-to-managed graphs remain closed until joint lifecycle. */
export function assertSupportedCatalog(records:readonly CatalogWriteRecord[]){
 const manifests=validatedCatalogOrder(records),sources=new Map(records.map(r=>[r.manifest.id,r.source]));
 for(const m of manifests){
  const source=sources.get(m.id);
  if(source==='managed'){
   if(!['tool','service'].includes(m.kind)||m.capabilities.length||m.resources.some(r=>r.kind!=='process'||r.retention!=='runtime')||m.resources.length>1||m.dependencies.length||(m.parent&&sources.get(m.parent)!=='static'))throw Error('managed profile requires independent offline tool/service or static parent');
  }else{
   for(const dependency of [...(m.parent?[m.parent]:[]),...m.dependencies.map(d=>d.id)]){
    if(sources.get(dependency)!=='static')throw Error('cross-registry dependencies require coordinated lifecycle');
   }
  }
 }
}
