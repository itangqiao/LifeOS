// Interaction adapted from Family Tree CN src/app.js calcHTML/renderCalcOut (MIT).
// Upstream notice: ../licenses/family-tree-cn.LICENSE.
// Use the already pinned relationship.js for calculation; no synthetic archive writes.
import relationship from '../vendor/relationship.min.mjs';
import {DIALECT,type Region} from './dialect.ts';
export const relationKeys=[['长辈',['爸爸','妈妈']],['平辈',['哥哥','弟弟','姐姐','妹妹']],['配偶',['老公','老婆']],['晚辈',['儿子','女儿']]] as const;
type Word=typeof relationKeys[number][1][number];
export function calculateKinship(chain:readonly Word[],sex:0|1){
 if(chain.length>12||chain.some(w=>!relationKeys.some(([,keys])=>(keys as readonly string[]).includes(w))))throw Error('invalid kinship chain');
 if(!chain.length)return {forward:[],reverse:[],generation:0};
 const text=chain.join('的'),options={text,sex,type:'default' as const};
 return {forward:relationship(options),reverse:relationship({...options,reverse:true}),generation:chain.reduce((n,w)=>n+(w==='爸爸'||w==='妈妈'?1:w==='儿子'||w==='女儿'?-1:0),0)};
}
export function regionalKinship(chain:readonly Word[],region:Region){
 // Exact recorded path only; historic candidates stay explicitly historic.
 return DIALECT.filter(e=>e.region===region&&e.path===chain.join('的'));
}
