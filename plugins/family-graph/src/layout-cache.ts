import {layoutDot,parseLayout,type PositionedGraph} from './layout.ts';
import type {GraphProjection} from './projection.ts';
/** Cache only anonymous layout geometry by node order and edge topology.
 * Current node names, roles and edge highlights are always projected afresh. */
export function createLayoutCache(render:(dot:string)=>string,limit=32){
 if(!Number.isInteger(limit)||limit<1||limit>64)throw Error('invalid cache limit');
 type Geometry={width:number;height:number;nodes:{x:number;y:number;width:number;height:number}[]};
 const cache=new Map<string,Geometry>();let hits=0,misses=0;
 return {
  layout(graph:GraphProjection):PositionedGraph{
   const key=layoutDot(graph);let g=cache.get(key);
   if(g){hits++;cache.delete(key);cache.set(key,g);}
   else{
    misses++;const result=parseLayout(graph,render(key));
    g={width:result.width,height:result.height,nodes:result.nodes.map(({x,y,width,height})=>({x,y,width,height}))};
    cache.set(key,g);if(cache.size>limit)cache.delete(cache.keys().next().value!);
   }
   return {width:g.width,height:g.height,nodes:graph.nodes.map((n,i)=>({...n,...g!.nodes[i]})),edges:graph.edges.map(e=>({...e}))};
  },
  stats(){return {hits,misses,size:cache.size};}
 };
}
