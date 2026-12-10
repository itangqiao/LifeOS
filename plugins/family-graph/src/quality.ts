import {parseFamily,type Family} from './model.ts';
import {recordedSiblingGroups} from './siblings.ts';
export type Issue={code:'birth-order'|'birth-year-missing'|'multiple-biological-parents'|'unknown-parent-type'|'disconnected'|'same-name';severity:'review'|'incomplete';members:string[];message:string};
/** Advisory only: never infer parentage, delete records, or block an edit. */
export function inspectQuality(input:Family){
 const f=parseFamily(input),issues:Issue[]=[],people=new Map(f.people.map(p=>[p.id,p]));
 const add=(code:Issue['code'],severity:Issue['severity'],members:string[],message:string)=>issues.push({code,severity,members,message});
 const biological=new Map<string,string[]>(),adj=new Map(f.people.map(p=>[p.id,[] as string[]]));
 for(const l of f.links){
  adj.get(l.from)!.push(l.to);adj.get(l.to)!.push(l.from);
  if(l.kind!=='parent')continue;
  if(!l.parentType||l.parentType==='unspecified')add('unknown-parent-type','incomplete',[l.from,l.to],'亲子类型待确认');
  if(l.parentType==='biological'){
   const list=biological.get(l.to)??[];list.push(l.from);biological.set(l.to,list);
   const a=people.get(l.from)!.birthYear,b=people.get(l.to)!.birthYear;
   if(a!==undefined&&b!==undefined&&a>=b)add('birth-order','review',[l.from,l.to],'已记录生亲出生年份不早于子女，请核对');
  }
 }
 for(const [id,parents] of biological)if(parents.length>2)add('multiple-biological-parents','review',[id,...parents],'已记录超过两位生亲，请核对关系类型');
 for(const p of f.people)if(p.birthYear===undefined)add('birth-year-missing','incomplete',[p.id],'出生年份未记录');
 const names=new Map<string,string[]>();
 for(const p of f.people){const name=p.name.normalize('NFKC').trim().toLowerCase();const list=names.get(name)??[];list.push(p.id);names.set(name,list);}
 for(const ids of names.values())if(ids.length>1)add('same-name','incomplete',ids,'存在同名成员，请使用独立 ID 区分');
 const reached=new Set([f.focus]),queue=[f.focus];
 for(let i=0;i<queue.length;i++)for(const id of adj.get(queue[i])!)if(!reached.has(id)){reached.add(id);queue.push(id);}
 const disconnected=f.people.filter(p=>!reached.has(p.id)).map(p=>p.id);
 if(disconnected.length)add('disconnected','incomplete',disconnected,'与档案中心暂无已记录连接');
 return {issues,counts:{review:issues.filter(x=>x.severity==='review').length,incomplete:issues.filter(x=>x.severity==='incomplete').length},ranks:recordedSiblingGroups(f)};
}
