import type {Family} from '../../../../plugins/family-graph/src/model.ts';
import type {projectPedigree} from '../../../../plugins/family-graph/src/pedigree.ts';

export type PedigreeRow=ReturnType<typeof projectPedigree>[number];
export const pedigreeSides=[['pat','父系'],['core','本家'],['mat','母系'],['inlaw','姻亲'],['unknown','待归类']] as const;

export function groupPedigreeRows(rows:readonly PedigreeRow[],family:Pick<Family,'links'>){
 const gens=[...new Set(rows.map(r=>r.generation))].sort((a,b)=>a===b?0:a===null?1:b===null?-1:b-a);
 return gens.map(g=>({g,cells:pedigreeSides.map(([side])=>{
  const members=rows.filter(r=>r.generation===g&&r.side===side).sort((a,b)=>(a.birthYear??99999)-(b.birthYear??99999)||a.id.localeCompare(b.id));
  const used=new Set<string>(),groups:PedigreeRow[][]=[];
  for(const row of members){if(used.has(row.id))continue;used.add(row.id);
   const partners=family.links.filter(l=>l.kind==='spouse'&&(l.from===row.id||l.to===row.id));
   const other=partners.length===1?(partners[0].from===row.id?partners[0].to:partners[0].from):null;
   const partner=members.find(p=>p.id===other&&!used.has(p.id));
   if(partner&&family.links.filter(l=>l.kind==='spouse'&&(l.from===partner.id||l.to===partner.id)).length===1){used.add(partner.id);groups.push([row,partner]);}else groups.push([row]);
  }
  return groups;
 })}));
}
