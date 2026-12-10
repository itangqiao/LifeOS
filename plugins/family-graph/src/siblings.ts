import type {Family,Person} from './model.ts';
export type SiblingEvidence = {kind:'full'|'half'|'shared'|'unconfirmed';sharedParents:string[]};
function biologicalParents(family:Family,id:string) {
  return new Set(family.links.filter(l=>l.kind==='parent'&&l.parentType==='biological'&&l.to===id).map(l=>l.from));
}
export function siblingEvidence(family:Family,a:string,b:string):SiblingEvidence {
  if(a===b||![a,b].every(id=>family.people.some(p=>p.id===id))) throw Error('invalid sibling pair');
  const first=biologicalParents(family,a),second=biologicalParents(family,b);
  const sharedParents=[...first].filter(id=>second.has(id)).sort();
  const complete=first.size===2&&second.size===2;
  return {kind:complete&&sharedParents.length===2?'full':complete&&sharedParents.length===1?'half':sharedParents.length?'shared':'unconfirmed',sharedParents};
}
export type RecordedRank={person:Person;position:number|null;count:number};
export type SiblingGroup={parent:Person;members:RecordedRank[];status:'ordered'|'incomplete'};
/** Only explicitly biological children of the same recorded parent.
 * Position is a rank within recorded data, never a claim about all siblings. */
export function recordedSiblingGroups(family:Family):SiblingGroup[] {
  return family.people.flatMap(parent=>{
    const ids=new Set(family.links.filter(l=>l.kind==='parent'&&l.parentType==='biological'&&l.from===parent.id).map(l=>l.to));
    if(ids.size<2) return [];
    const children=family.people.filter(p=>ids.has(p.id));
    const known=children.every(p=>p.birthYear!==undefined)&&new Set(children.map(p=>p.birthYear)).size===children.length;
    const sorted=known?[...children].sort((a,b)=>a.birthYear!-b.birthYear!):children;
    return [{parent,members:sorted.map((person,i)=>({person,position:known?i+1:null,count:children.length})),status:known?'ordered' as const:'incomplete' as const}];
  });
}
