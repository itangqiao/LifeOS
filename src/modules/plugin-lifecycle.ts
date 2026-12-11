import {businessAppRecipes,enabledPluginApps} from './plugin-apps.ts';
import type {ActivationSnapshot} from '../supervisor/filesystem.ts';
import type {CatalogSnapshot,CatalogEntry} from '../supervisor/catalog-impact.ts';
export type LifecycleRow={id:string;name:string;source:'static'|'managed'|'discovered';entry?:CatalogEntry;version:string|null;activation:'unknown'|'missing'|'enabled'|'disabled'|'blocked'|'eligible'|'draining';navigation:'registered'|'hidden'|'none'|'unknown'};
/** Derive a view only; never use this observation as authorization. */
export function lifecycleRows(catalog:CatalogSnapshot|null,snapshot:ActivationSnapshot|null):LifecycleRow[]{
 const nav=new Set(enabledPluginApps(snapshot).map(s=>s.manifest.id));
 const result:LifecycleRow[]=(catalog?.entries??[]).map(entry=>{
  const local=snapshot?.statuses.find(s=>s.manifest.id===entry.id);
  const coherent=!!local&&local.manifest.version===entry.version&&local.desiredEnabled===entry.desiredEnabled&&local.effective===entry.staticEffective;
  return {id:entry.id,name:entry.name,source:entry.source,entry,version:entry.version,
   activation:entry.source==='managed'?(entry.draining?'draining':entry.eligibility==='blocked'?'blocked':entry.eligibility==='eligible'?(entry.desiredEnabled?'eligible':'disabled'):'unknown'):!coherent?'unknown':local.effective?'enabled':local.desiredEnabled?'blocked':'disabled',
   navigation:entry.source==='managed'?'none':!coherent?'unknown':nav.has(entry.id)?'registered':'hidden'};
 });
 for(const recipe of businessAppRecipes)if(!result.some(r=>r.id===recipe.id)){
  result.push({id:recipe.id,name:recipe.name,source:'discovered',version:null,activation:catalog&&snapshot&&!snapshot.statuses.some(s=>s.manifest.id===recipe.id)?'missing':'unknown',navigation:'unknown'});
 }
 return result;
}
