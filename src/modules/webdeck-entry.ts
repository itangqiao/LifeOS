import type {ActivationSnapshot} from '../supervisor/filesystem.ts';
export const WEBDECK_ID='webdeck.bookmarks';
/** Only the supported stateless host-registration package is eligible.
 * The fixed hosted service checks the same activation snapshot; no resource purge. */
export function webdeckEnabled(snapshot:ActivationSnapshot|null){return !!snapshot?.statuses.some(s=>{const m=s.manifest;return s.effective&&m.id===WEBDECK_ID&&['0.1.0','0.1.1'].includes(m.version)&&m.kind==='native'&&m.entrypoints.ui==='dist/index.html'&&!m.entrypoints.service&&!m.parent&&!m.dependencies.length&&!m.capabilities.length&&!m.resources.length;});}
export function webdeckOrigin(value:string|undefined):string|null{if(!value)return null;try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)return null;return u.origin;}catch{return null;}}

/** Opt-in exact HTTPS parent on a different hostname (host-only session cookie isolation).
 * Operator configures both names within one schemeful site; browser Fetch Metadata
 * and CSP are the enforcement of site/ancestor, not suffix guessing. */
export function webdeckEmbedParent(deck:string|null,parent:string|undefined):string|null{
 const origin=webdeckOrigin(parent);if(!deck||!origin)return null;
 const d=webdeckOrigin(deck);if(!d||new URL(d).hostname===new URL(origin).hostname)return null;
 return origin;
}
