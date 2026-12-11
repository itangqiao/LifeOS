import {changeFocus,parseFamily,type Family,type Link,type Person} from './model.ts';

export type GraphOptions={focus?:string;query?:string;depth?:number;selected?:string};
export type GraphNode={id:string;name:string;sex:Person['sex'];note?:string;distance:number|null;role:'focus'|'match'|'context'|'visible';selected:boolean};
export type GraphEdge={id:string;from:string;to:string;kind:Link['kind'];parentType?:Link['parentType'];highlighted:boolean};
export type GraphProjection={focus:string;nodes:GraphNode[];edges:GraphEdge[];matched:number;total:number;omitted:number;route:{status:'none'|'self'|'connected'|'disconnected';nodes:string[];edges:string[]}};
const edgeId=(l:Link)=>l.kind==='spouse'?'spouse:'+ [l.from,l.to].sort().join(':'):'parent:'+l.from+':'+l.to;
const normalize=(s:string)=>s.normalize('NFKC').trim().toLowerCase();
/** One deterministic shortest witness through recorded edges, not an assertion
 * of unique kinship. Search filters the view only, never the source archive. */
export function projectGraph(input:Family,options:GraphOptions={}):GraphProjection {
  const f=changeFocus(parseFamily(input),options.focus??input.focus);
  const people=new Map(f.people.map(p=>[p.id,p]));
  const selected=options.selected;
  if(selected!==undefined&&!people.has(selected))throw Error('unknown selected member');
  const depth=options.depth;
  if(depth!==undefined&&(!Number.isInteger(depth)||depth<0||depth>12))throw Error('invalid view depth');
  if(options.query!==undefined&&(typeof options.query!=='string'||options.query.length>120))throw Error('invalid search');
  const query=normalize(options.query??'');
  const adjacency=new Map(f.people.map(p=>[p.id,[] as {to:string;edge:string}[]]));
  for(const l of f.links){
    const edge=edgeId(l);
    adjacency.get(l.from)!.push({to:l.to,edge});
    adjacency.get(l.to)!.push({to:l.from,edge});
  }
  for(const neighbors of adjacency.values())neighbors.sort((a,b)=>a.to<b.to?-1:a.to>b.to?1:0);
  const distances=new Map<string,number>([[f.focus,0]]);
  const previous=new Map<string,{from:string;edge:string}>();
  const queue=[f.focus];
  for(let i=0;i<queue.length;i++){
    const from=queue[i];
    for(const next of adjacency.get(from)!){
      if(distances.has(next.to))continue;
      distances.set(next.to,distances.get(from)!+1);
      previous.set(next.to,{from,edge:next.edge});queue.push(next.to);
    }
  }
  function witness(id:string){
    if(!distances.has(id))return {nodes:[] as string[],edges:[] as string[]};
    const nodes=[id],edges:string[]=[];
    while(id!==f.focus){
      const prev=previous.get(id)!;edges.push(prev.edge);id=prev.from;nodes.push(id);
    }
    return {nodes:nodes.reverse(),edges:edges.reverse()};
  }
  const matches=new Set(f.people.filter(p=>(depth===undefined||(distances.get(p.id)??Infinity)<=depth)&&(!query||[p.name,p.id,p.localTitle??'',p.note??''].some(s=>normalize(s).includes(query)))).map(p=>p.id));
  const visible=new Set<string>([f.focus]);
  for(const id of matches){visible.add(id);for(const step of witness(id).nodes)visible.add(step);}
  const route:GraphProjection['route']=selected===undefined?{status:'none',nodes:[],edges:[]}:selected===f.focus?{status:'self',nodes:[f.focus],edges:[]}:distances.has(selected)?{status:'connected',...witness(selected)}:{status:'disconnected',nodes:[],edges:[]};
  if(selected!==undefined){visible.add(selected);for(const id of route.nodes)visible.add(id);}
  const highlighted=new Set(route.edges);
  const nodes=f.people.filter(p=>visible.has(p.id)).map((p):GraphNode=>({id:p.id,name:p.name,sex:p.sex,...(p.note?{note:p.note}:{}),distance:distances.get(p.id)??null,role:p.id===f.focus?'focus':matches.has(p.id)?query?'match':'visible':'context',selected:p.id===selected}));
  const edges=f.links.filter(l=>visible.has(l.from)&&visible.has(l.to)).map((l):GraphEdge=>({id:edgeId(l),from:l.from,to:l.to,kind:l.kind,...(l.parentType===undefined?{}:{parentType:l.parentType}),highlighted:highlighted.has(edgeId(l))}));
  return {focus:f.focus,nodes,edges,matched:matches.size,total:f.people.length,omitted:f.people.length-nodes.length,route};
}
