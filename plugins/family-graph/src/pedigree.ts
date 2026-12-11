// Family Tree CN (MIT), sideOf adapted from src/engine.js at
// 3cab69b515c102e947018a078c6caad274bbc3e0. Copyright (c) 2026 Johnhuasheng.
// Full notice: ../licenses/family-tree-cn.LICENSE.
// The existing LifeOS relation model remains authoritative.
import {changeFocus,derive,type Family,type Calculator} from './model.ts';
import {compareRelationDialect,type Region} from './dialect.ts';
type Side='pat'|'core'|'mat'|'inlaw'|'unknown';
const codes:Record<string,string>={'爸爸':'f','妈妈':'m','养父':'f','养母':'m','继父':'f','继母':'m','父母':'u','养父母':'u','继父母':'u','儿子':'s','女儿':'d','养子':'s','养女':'d','继子':'s','继女':'d','子女':'c','养子女':'c','继子女':'c','老公':'h','老婆':'w','配偶':'p'};
const up=(c:string)=>/^(f|m|u)$/.test(c),down=(c:string)=>/^(s|d|c)$/.test(c),spouse=(c:string)=>/^(h|w|p)$/.test(c);
// Adapt upstream sideOf to explicit recorded edge paths, including unknown
// sex and shared-parent sibling evidence. Conflicting paths stay unclassified.
function sideOf(path:string[]):Side {
 const normalized=[...path];
 if(normalized.length>1&&up(normalized[0])&&down(normalized[1]))normalized.splice(0,2,'sib');
 if(normalized.length<=1)return 'core';
 for(let i=0;i<normalized.length-1;i++){
  if(spouse(normalized[i])&&(up(normalized[i+1])||normalized[i+1]==='sib'))return 'inlaw';
 }
 if(normalized[0]==='f')return 'pat';
 if(normalized[0]==='m')return 'mat';
 if(normalized[0]==='u')return 'unknown';
 return 'core';
}
export function projectPedigree(family:Family,focus:string,calculate:Calculator,left:Region,right:Region,scope:'modern'|'historical'|'all'){
 const f=changeFocus(family,focus);
 return derive(f,calculate).map(r=>{
  const paths=r.path.map(p=>p.split('的').map(w=>codes[w]??'?'));
  const known=paths.length>0&&paths.every(p=>!p.includes('?'));
  const generations=new Set(known?paths.map(p=>p.reduce((g,c)=>g+(up(c)?1:down(c)?-1:0),0)):[]);
  const sides=new Set(known?paths.map(sideOf):[]);
  const generation=r.status==='self'?0:generations.size===1?[...generations][0]:null;
  const side:Side=r.status==='self'?'core':sides.size===1&&generation!==null?[...sides][0]:'unknown';
  return {id:r.person.id,name:r.person.name,birthYear:r.person.birthYear,confirmed:r.person.localTitle??null,titles:r.titles,status:r.status,path:r.path,generation,side,comparison:compareRelationDialect(r,left,right,scope)};
 });
}
