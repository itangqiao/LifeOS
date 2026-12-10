import {createHash} from 'node:crypto';
import {parseManifest,resourceIdentity} from '../../packages/plugin-sdk/src/index.ts';
import {catalogEligibility,type CatalogActivationRecord} from './catalog-activation.ts';

export type ResourceOperation='read'|'compare-and-swap';
/** Host-authenticated principal, never deserialized from plugin/HTTP input.
 * Instance identifies a particular installation, not the stable resource. */
export type ResourcePrincipal={subjectId:string;pluginId:string;installationId:string};
export type ResourceGrant={
 grantId:string;subjectId:string;pluginId:string;installationId:string;revision:string;manifestHash:string;
 identity:string;operations:readonly ResourceOperation[];state:'approved'|'revoked';expiresAt:number;
};
export type ResourceEvidence={
 catalog:readonly CatalogActivationRecord[];installationId:string;grant?:ResourceGrant;
 runtimeReady:boolean;draining:boolean;
};
export type ResourceAccess={grantId:string;identity:string;pluginId:string;installationId:string;revision:string;operation:ResourceOperation};
const id=/^[a-zA-Z0-9_-]{1,128}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sha=(m:unknown)=>createHash('sha256').update(JSON.stringify(parseManifest(m))).digest('hex');
/** Pure authorization decision. All evidence comes from the trusted host;
 * the request supplies only a declared resource key and a fixed operation. */
export function authorizeResourceAccess(principal:ResourcePrincipal,key:string,operation:ResourceOperation,e:ResourceEvidence,now=Date.now()):ResourceAccess{
 if(!id.test(principal.subjectId)||!uuid.test(principal.installationId)||!Number.isSafeInteger(now)||!['read','compare-and-swap'].includes(operation))throw Error('invalid resource access request');
 const current=e.catalog.find(r=>r.manifest.id===principal.pluginId);
 const eligibility=catalogEligibility(e.catalog).find(s=>s.id===principal.pluginId);
 if(!current||current.source!=='managed'||!eligibility?.eligible||e.runtimeReady!==true||e.draining!==false||e.installationId!==principal.installationId)throw Error('plugin resource lifecycle unavailable');
 const m=parseManifest(current.manifest);
 if(!m.capabilities.includes('data.own'))throw Error('data.own capability required');
 const resource=m.resources.find(r=>r.kind==='database'&&r.retention==='business'&&r.key===key);
 if(!resource)throw Error('owned database resource required');
 const identity=resourceIdentity(m.id,resource),g=e.grant;
 if(!g||g.state!=='approved'||!uuid.test(g.grantId)||g.subjectId!==principal.subjectId||g.pluginId!==m.id||g.installationId!==principal.installationId||g.revision!==current.revision||g.manifestHash!==sha(m)||g.identity!==identity||
 !Number.isSafeInteger(g.expiresAt)||g.expiresAt<=now||!Array.isArray(g.operations)||g.operations.some(op=>!['read','compare-and-swap'].includes(op))||new Set(g.operations).size!==g.operations.length||!g.operations.includes(operation))throw Error('matching active resource grant required');
 return {grantId:g.grantId,identity,pluginId:m.id,installationId:principal.installationId,revision:current.revision,operation};
}
/** Mandatory host transaction boundary: current installation, capability
 * grant, effective state, resource instance and the read/CAS commit must be
 * coordinated together. Implementations must exclude revoke/disable/uninstall
 * through commit or atomically recheck them in the same database transaction.
 * This contract cannot make an in-memory adapter authoritative. */
export interface ResourceAuthority{
 withCurrent<T>(principal:ResourcePrincipal,key:string,run:(evidence:ResourceEvidence)=>Promise<T>):Promise<T>;
}
/** Host-only callback. A future concrete broker chooses a fixed storage
 * handler, never forwards SQL, paths or this callback to untrusted plugins. */
export async function withResourceAccess<T>(authority:ResourceAuthority,principal:ResourcePrincipal,key:string,operation:ResourceOperation,run:(access:ResourceAccess)=>Promise<T>){
 const subject=Object.freeze({...principal});
 return authority.withCurrent(subject,key,async e=>run(authorizeResourceAccess(subject,key,operation,e)));
}
