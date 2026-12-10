import type {GraphProjection} from './projection.ts';
export type PositionedNode=GraphProjection['nodes'][number]&{x:number;y:number;width:number;height:number};
export type PositionedGraph={width:number;height:number;nodes:PositionedNode[];edges:GraphProjection['edges']};
/** Graphviz receives internal IDs only. Fixed geometry avoids embedding private
 * names into process arguments, DOT or diagnostics. */
export function layoutDot(graph:GraphProjection):string{
 const ids=new Map(graph.nodes.map((n,i)=>[n.id,'n'+i]));
 return ['digraph family {','graph [rankdir=TB,nodesep=0.35,ranksep=0.65];','node [shape=box,width=1.8,height=0.65,fixedsize=true,label=""];',...graph.nodes.map(n=>ids.get(n.id)+';'),...graph.edges.map(e=>e.kind==='spouse'?'{rank=same; '+ids.get(e.from)+'; '+ids.get(e.to)+';} '+ids.get(e.from)+' -> '+ids.get(e.to)+' [dir=none,constraint=false];':ids.get(e.from)+' -> '+ids.get(e.to)+';'),'}'].join('\n');
}
/** Parse only bounded Graphviz plain geometry, never execute or inject its output. */
export function parseLayout(graph:GraphProjection,plain:string):PositionedGraph{
 if(plain.length>256*1024)throw Error('layout too large');
 const lines=plain.trim().split(/\r?\n/),head=lines[0]?.split(/\s+/);
 if(head?.[0]!=='graph'||head.length!==4||Number(head[1])!==1)throw Error('invalid graph geometry');
 const w=Number(head[2]),h=Number(head[3]),scale=72,pad=24;
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||w>500||h>500)throw Error('invalid graph bounds');
 const geometry=new Map<number,{x:number;y:number;width:number;height:number}>();
 for(const line of lines.slice(1)){
  const t=line.split(/\s+/);
  if(t[0]!=='node')continue;
  if(!/^n\d+$/.test(t[1]??''))throw Error('unknown graph node');
  const i=Number(t[1].slice(1)),[x,y,width,height]=t.slice(2,6).map(Number);
  if(i>=graph.nodes.length||geometry.has(i)||![x,y,width,height].every(Number.isFinite)||x<0||y<0||x>w||y>h||width<=0||height<=0||width>w||height>h)throw Error('invalid node geometry');
  geometry.set(i,{x:x*scale+pad,y:(h-y)*scale+pad,width:width*scale,height:height*scale});
 }
 if(geometry.size!==graph.nodes.length||lines.at(-1)!=='stop')throw Error('incomplete layout');
 return {width:w*scale+pad*2,height:h*scale+pad*2,nodes:graph.nodes.map((n,i)=>({...n,...geometry.get(i)!})),edges:graph.edges};
}
