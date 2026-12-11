// Sibling entry adapted from Family Tree CN engine.js addRel (MIT).
// Notice: ../licenses/family-tree-cn.LICENSE.
// Use explicit parent edges and the existing archive edit protocol. Unlike
// upstream automatic parent copying, only user-confirmed parents are linked.
import {type Family,type Person,type ParentType,type Link} from './model.ts';
export function recordedParents(family:Family,anchor:string){
 return family.links.filter((l):l is Extract<Link,{kind:'parent'}>=>l.kind==='parent'&&l.to===anchor).map(l=>({person:family.people.find(p=>p.id===l.from)!,type:l.parentType??'unspecified'}));
}
export function siblingPatch(family:Family,anchor:string,person:Person,parents:readonly string[],parentType:ParentType){
 const candidates=recordedParents(family,anchor);
 if(!family.people.some(p=>p.id===anchor)||!parents.length||new Set(parents).size!==parents.length||parents.some(id=>!candidates.some(p=>p.person.id===id)))throw Error('请选择已登记的共同父母');
 if(family.people.some(p=>p.id===person.id))throw Error('成员 ID 已存在');
 return [{op:'add-person',person},...parents.map(from=>({op:'add-link',link:{from,to:person.id,kind:'parent',parentType}}))];
}
