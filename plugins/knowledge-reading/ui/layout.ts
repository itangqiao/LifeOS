export const LAYOUT_KEY='lifeos.knowledge-reading.layout.v1';
export const widths={left:[224,256,288,320,352],right:[256,288,320,352,384]} as const;
export type Side=keyof typeof widths;
export type Layout={leftWidth:number;rightWidth:number;leftCollapsed:boolean;rightCollapsed:boolean};
export const defaultLayout:Layout={leftWidth:256,rightWidth:320,leftCollapsed:false,rightCollapsed:false};
export function nearestWidth(side:Side,value:number):number{
 const options:readonly number[]=widths[side];
 if(!Number.isFinite(value))return defaultLayout[side==='left'?'leftWidth':'rightWidth'];
 return options.reduce((best,next)=>Math.abs(next-value)<Math.abs(best-value)?next:best);
}
export function parseLayout(raw:string|null):Layout{
 if(!raw||raw.length>512)return {...defaultLayout};
 try{
  const row=JSON.parse(raw);
  if(!row||typeof row!=='object'||Array.isArray(row))return {...defaultLayout};
  const valid=(side:Side,value:unknown):value is number=>typeof value==='number'&&(widths[side] as readonly number[]).includes(value);
  return {
   leftWidth:valid('left',row.leftWidth)?row.leftWidth:defaultLayout.leftWidth,
   rightWidth:valid('right',row.rightWidth)?row.rightWidth:defaultLayout.rightWidth,
   leftCollapsed:row.leftCollapsed===true,rightCollapsed:row.rightCollapsed===true
  };
 }catch{return {...defaultLayout};}
}
export function readLayout(storage:Pick<Storage,'getItem'>):Layout{
 try{return parseLayout(storage.getItem(LAYOUT_KEY));}catch{return {...defaultLayout};}
}
export function writeLayout(storage:Pick<Storage,'setItem'>,layout:Layout):void{
 try{storage.setItem(LAYOUT_KEY,JSON.stringify(layout));}catch{/* Session layout remains usable. */}
}
