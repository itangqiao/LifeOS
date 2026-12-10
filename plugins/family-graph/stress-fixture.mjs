import {writePrivateNew} from './src/private-files.ts';
import {encodeFamily} from './src/archive.ts';
import {parseFamily} from './src/model.ts';
// Four generations, 10 two-person families per generation; all synthetic.
const people=Array.from({length:80},(_,i)=>({id:'p'+i,name:'虚构成员'+i,sex:i%2?'female':'male',birthYear:1920+Math.floor(i/20)*25+i%10}));
const links=[];
for(let g=0;g<4;g++)for(let i=0;i<20;i+=2)links.push({from:'p'+(g*20+i),to:'p'+(g*20+i+1),kind:'spouse'});
for(let g=1;g<4;g++)for(let i=0;i<20;i++){
  const pair=(Math.floor(i/2)+(i%2?1:0))%10*2;
  for(let j=0;j<2;j++)links.push({from:'p'+((g-1)*20+pair+j),to:'p'+(g*20+i),kind:'parent',parentType:'biological'});
}
const family=parseFamily({focus:'p60',people,links});
if(family.people.length!==80||family.links.length!==160)throw Error('fixture bounds');
await writePrivateNew(process.argv[2],encodeFamily(family));
