// Interaction adapted from Family Tree CN src/app.js calcHTML/renderCalcOut (MIT).
// Upstream notice: ../licenses/family-tree-cn.LICENSE.
// Use the already pinned relationship.js for calculation; no synthetic archive writes.
import relationship from '../vendor/relationship.min.mjs';
import {DIALECT,type Region} from './dialect.ts';
export const relationKeys=[['长辈',['爸爸','妈妈']],['平辈',['哥哥','弟弟','姐姐','妹妹','兄弟','姐妹']],['配偶',['老公','老婆']],['晚辈',['儿子','女儿']]] as const;
type Word=typeof relationKeys[number][1][number];
export function calculateKinship(chain:readonly Word[],sex:0|1){
 if(chain.length>12||chain.some(w=>!relationKeys.some(([,keys])=>(keys as readonly string[]).includes(w))))throw Error('invalid kinship chain');
 if(!chain.length)return {forward:[],reverse:[],generation:0};
 const generation=chain.reduce((n,w)=>n+(w==='爸爸'||w==='妈妈'?1:w==='儿子'||w==='女儿'?-1:0),0);
 const unspecified=chain.filter(w=>w==='兄弟'||w==='姐妹').length;
 // Never choose one relative when a generic sibling has two possible age orders.
 // Bound the expansion to 64 calls; the UI reports an unresolved chain beyond that.
 if(unspecified>6)return {forward:[],reverse:[],generation};
 let variants:string[][]=[[]];
 for(const word of chain){const options=word==='兄弟'?['哥哥','弟弟']:word==='姐妹'?['姐姐','妹妹']:[word];variants=variants.flatMap(prefix=>options.map(w=>[...prefix,w]));}
 const forward=new Set<string>(),reverse=new Set<string>();
 for(const words of variants){
  const options={text:words.join('的'),sex,type:'default' as const};
  const actualForward=relationship(options),actualReverse=relationship({...options,reverse:true});
  // The engine uses specific forms such as 姨哥/姨弟 for some first cousins.
  // For an exact parent-sibling-child chain, retain those titles and also
  // expose the common 堂/表 names in both directions. Relative ages are unknown.
  const [parent,sibling,child]=words;
  if(words.length===3&&(parent==='爸爸'||parent==='妈妈')&&['哥哥','弟弟','姐姐','妹妹'].includes(sibling)&&(child==='儿子'||child==='女儿')){
   const prefix=parent==='爸爸'&&(sibling==='哥哥'||sibling==='弟弟')?'堂':'表';
   for(const suffix of child==='儿子'?['哥','弟']:['姐','妹'])forward.add(prefix+suffix);
   for(const suffix of sex===1?['哥','弟']:['姐','妹'])reverse.add(prefix+suffix);
  }
  for(const t of actualForward)forward.add(t);
  for(const t of actualReverse)reverse.add(t);
 }
 return {forward:[...forward],reverse:[...reverse],generation};
}
export function regionalKinship(chain:readonly Word[],region:Region){
 // Exact recorded path only; historic candidates stay explicitly historic.
 return DIALECT.filter(e=>e.region===region&&e.path===chain.join('的'));
}

// Bounded, read-only presets. Standard terms are calculated by the pinned engine;
// local terms are only exact, separately sourced records. No synthetic family nodes.
export type KinshipPreset={group:string;chain:Word[]};
export const kinshipPresets:readonly KinshipPreset[]=(()=>{
 const rows:KinshipPreset[]=[],seen=new Set<string>();
 const add=(group:string,chain:Word[])=>{const key=chain.join('的');if(!seen.has(key)){seen.add(key);rows.push({group,chain});}};
 const parents=['爸爸','妈妈'] as const,siblings=['哥哥','弟弟','姐姐','妹妹'] as const,children=['儿子','女儿'] as const,spouses=['老公','老婆'] as const;
 for(const parent of parents){const group=parent==='爸爸'?'父系':'母系';add(group,[parent]);for(const gp of parents){add(group,[parent,gp]);for(const gg of parents){add(group,[parent,gp,gg]);for(const ggg of parents)add(group,[parent,gp,gg,ggg]);}for(const sibling of siblings){add(group,[parent,gp,sibling]);for(const child of children)add(group,[parent,gp,sibling,child]);}}
 for(const sibling of siblings){add(group,[parent,sibling]);add(group,[parent,sibling,sibling==='哥哥'||sibling==='弟弟'?'老婆':'老公']);for(const child of children){add(group,[parent,sibling,child]);add(group,[parent,sibling,child,child==='儿子'?'老婆':'老公']);for(const grandchild of children)add(group,[parent,sibling,child,grandchild]);}for(const other of ['兄弟','姐妹'] as const)for(const child of children)add(group,[parent,sibling,other,child]);}}
 for(const sibling of siblings){add('兄弟姐妹',[sibling]);add('兄弟姐妹',[sibling,sibling==='哥哥'||sibling==='弟弟'?'老婆':'老公']);for(const child of children){add('兄弟姐妹',[sibling,child]);add('兄弟姐妹',[sibling,child,child==='儿子'?'老婆':'老公']);for(const grandchild of children)add('兄弟姐妹',[sibling,child,grandchild]);}}
 for(const spouse of spouses){add('配偶与姻亲',[spouse]);for(const parent of parents){add('配偶与姻亲',[spouse,parent]);for(const gp of parents)add('配偶与姻亲',[spouse,parent,gp]);for(const sibling of siblings){add('配偶与姻亲',[spouse,parent,sibling]);for(const child of children)add('配偶与姻亲',[spouse,parent,sibling,child]);}}for(const sibling of siblings){add('配偶与姻亲',[spouse,sibling]);add('配偶与姻亲',[spouse,sibling,sibling==='哥哥'||sibling==='弟弟'?'老婆':'老公']);for(const child of children)add('配偶与姻亲',[spouse,sibling,child]);}}
 for(const child of children){add('子孙',[child]);const spouse=child==='儿子'?'老婆':'老公';add('子孙',[child,spouse]);for(const parent of parents)add('配偶与姻亲',[child,spouse,parent]);for(const gc of children){add('子孙',[child,gc]);for(const ggc of children){add('子孙',[child,gc,ggc]);for(const gggc of children)add('子孙',[child,gc,ggc,gggc]);}}}
 return rows;
})();
