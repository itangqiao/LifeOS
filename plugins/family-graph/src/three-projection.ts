// Feed upstream G3 with a deterministic witness of recorded LifeOS edges.
import type {Family} from './model.ts';
import type {projectPedigree} from './pedigree.ts';
import {projectGraph} from './projection.ts';
type Row=ReturnType<typeof projectPedigree>[number];
export type ThreeProjection={rows:{p:{id:string;name:string;yr?:number};gen:number;side:'pat'|'core'|'mat'|'inlaw';toks:{node:string}[];codes:string[];sortKey:[number,string,number];term:{t:string}}[];omitted:string[]};
export function projectThree(family:Family,focus:string,rows:readonly Row[],visibleIds:readonly string[],term:(row:Row)=>string):ThreeProjection{
 const known=new Map(rows.filter(r=>r.generation!==null&&r.side!=='unknown').map(r=>[r.id,r]));
 const wanted=new Set([focus,...visibleIds]);const routes=new Map<string,string[]>();
 const omitted:string[]=[];
 for(const id of wanted){const route=projectGraph(family,{focus,selected:id}).route.nodes;if(route.length&&route.every(id=>known.has(id))){for(let n=0;n<route.length;n++)if(!routes.has(route[n]))routes.set(route[n],route.slice(0,n+1));}else omitted.push(id);}
 const result:ThreeProjection['rows']=[];
 for(const [id,path] of routes){const row=known.get(id)!;const first=path[1],p=family.people.find(p=>p.id===first);const edge=family.links.find(l=>(l.from===focus&&l.to===first)||(l.to===focus&&l.from===first));const code=edge?.kind==='spouse'?(p?.sex==='male'?'h':'w'):edge?.to===focus?(p?.sex==='male'?'f':p?.sex==='female'?'m':'s'):(p?.sex==='female'?'d':'s');
 result.push({p:{id,name:row.name,yr:row.birthYear},gen:row.generation!,side:row.side as ThreeProjection['rows'][number]['side'],toks:path.slice(1).map(node=>({node})),codes:first?[code]:[],sortKey:[row.generation!,row.name,row.birthYear??99999],term:{t:term(row)}});
 }
 return {rows:result,omitted};
}
