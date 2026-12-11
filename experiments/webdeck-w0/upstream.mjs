import {mkdir,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {createHash} from 'node:crypto';
const homarr='c2a11834bd411e8fc962be6d7a4ad6ee4f430770',mue='678e1d71161303d89a9b7ed94ce39281b9bb0505';
const files=[
 ['homarr-labs/homarr',homarr,'packages/boards/src/grid/engine.ts','homarr/engine.ts','32342340481350ea8fc7541f9d193a51bdd0d5c3'],
 ['homarr-labs/homarr',homarr,'packages/boards/src/grid/placement.ts','homarr/placement.ts','1c6e55e3dc6dac714dea6960d34d3e8bdd9393e5'],
 ['homarr-labs/homarr',homarr,'packages/boards/src/grid/types.ts','homarr/types.ts','a13a921ff954f42c9c3990eb3bced488284d9ca2'],
 ['homarr-labs/homarr',homarr,'LICENSE','homarr/LICENSE','46fa751ae40312ce79abc612850bda6a1fcfbe17'],
 ['mue/mue',mue,'src/features/quicklinks/options/components/SortableList.jsx','mue/SortableList.jsx','4e143c6e69f5a1fa18ac060bee7c9ea3d21a4f89'],
 ['mue/mue',mue,'src/features/quicklinks/options/components/SortableItem.jsx','mue/SortableItem.jsx','b3caefb92d43d7475562f10d8004dd6572af1b5d'],
 ['mue/mue',mue,'src/features/quicklinks/options/components/DragHandle.jsx','mue/DragHandle.jsx','8c8c8c35399eca32eb9d4024e5350b258d12df40'],
 ['mue/mue',mue,'LICENSE','mue/LICENSE','97f7401c05ef2474a54de1754f21584f4a47b854']
];
for(const [repo,ref,path,target,expected] of files){
 const r=await fetch('https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+path,{signal:AbortSignal.timeout(20000),redirect:'error'});if(!r.ok)throw Error(repo+'/'+path+' HTTP '+r.status);
 const b=Buffer.from(await r.arrayBuffer()),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');if(sha!==expected)throw Error('blob mismatch '+path+' '+sha);
 const dest='upstream/'+target;await mkdir(dirname(dest),{recursive:true});await writeFile(dest,b);console.log('verified',repo,ref,path,sha);
}
