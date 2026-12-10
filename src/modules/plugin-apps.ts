import type {ActivationSnapshot,PluginStatus} from '../supervisor/filesystem.ts';
const validId=/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/;
export function isPluginAppId(id:string){return id.length<=96&&validId.test(id);}
export function pluginAppHref(id:string){if(!isPluginAppId(id))throw Error('invalid plugin app id');return '/apps/'+encodeURIComponent(id);}
export function staticPluginHref(id:string){if(!isPluginAppId(id))throw Error('invalid plugin app id');return 'http://127.0.0.1:3001/view/'+encodeURIComponent(id);}
/** Actual static supervisor state only; a planned/managed entry or desired state cannot grant a page. */
export function enabledPluginApps(snapshot:ActivationSnapshot|null):PluginStatus[]{
 return (snapshot?.statuses??[]).filter(s=>s.effective===true&&s.manifest.kind==='native'&&!!s.manifest.entrypoints.ui&&isPluginAppId(s.manifest.id));
}
