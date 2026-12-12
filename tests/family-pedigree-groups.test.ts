import assert from 'node:assert/strict';
import test from 'node:test';
import type {Link} from '../plugins/family-graph/src/model.ts';
import {groupPedigreeRows,pedigreeSides,type PedigreeRow} from '../src/features/family/model/pedigree-groups.ts';

const row=(id:string,generation:PedigreeRow['generation'],side:PedigreeRow['side']='core',birthYear?:number):PedigreeRow=>({
 id,name:id,generation,side,birthYear,confirmed:null,titles:[],status:'disconnected',path:[],comparison:{status:'uncertain',left:[],right:[]},
});
const spouse=(from:string,to:string):Link=>({from,to,kind:'spouse'});

test('pedigree grouping keeps generation and column order with unknown values last',()=>{
 const grouped=groupPedigreeRows([row('unknown',null,'unknown'),row('sibling',0),row('grandparent',2,'pat'),row('child',-1)],{links:[]});
 assert.deepEqual(pedigreeSides.map(([side])=>side),['pat','core','mat','inlaw','unknown']);
 assert.deepEqual(grouped.map(({g})=>g),[2,0,-1,null]);
 assert.deepEqual(grouped[0].cells[0].map(group=>group.map(x=>x.id)),[['grandparent']]);
 assert.deepEqual(grouped[3].cells[4].map(group=>group.map(x=>x.id)),[['unknown']]);
});

test('pedigree grouping pairs mutual unique spouses only within their visible cell',()=>{
 const rows=[row('young',0,'core',1995),row('older',0,'core',1987),row('a',0),row('b',0),row('inlaw',0,'inlaw')];
 const links=[spouse('young','older'),spouse('a','inlaw')];
 const cells=(current:Link[])=>groupPedigreeRows(rows,{links:current})[0].cells.map(groups=>groups.map(group=>group.map(x=>x.id)));
 assert.deepEqual(cells(links)[1],[['older','young'],['a'],['b']]);
 assert.deepEqual(cells(links)[3],[['inlaw']]);
 assert.deepEqual(cells([...links,spouse('older','b')])[1],[['older'],['young'],['a'],['b']]);
 assert.deepEqual(rows.map(x=>x.id),['young','older','a','b','inlaw']);
});
