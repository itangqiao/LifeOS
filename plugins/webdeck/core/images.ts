import {InvalidWorkspace} from './model.ts';
export const imageLimits={icon:{bytes:48*1024,width:128,height:128},wallpaper:{bytes:500*1024,width:1920,height:1080}} as const;
export type ImageKind=keyof typeof imageLimits;
/** Only bounded, static PNG/JPEG data URLs. Never fetch an arbitrary URL or accept SVG. */
export function validateImage(value:unknown,kind:ImageKind):string|undefined{
 if(value===undefined||value===null)return undefined;
 const cap=imageLimits[kind],bad=()=>{throw new InvalidWorkspace('无效图片或尺寸超限');};
 if(typeof value!=='string'||value.length>Math.ceil(cap.bytes/3)*4+32)return bad();
 const m=/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);if(!m||m[2].length%4)return bad();
 let b:string;try{b=atob(m[2]);}catch{return bad();}if(b.length>cap.bytes||btoa(b)!==m[2])return bad();
 const n=(i:number)=>b.charCodeAt(i),u16=(i:number)=>n(i)*256+n(i+1),u32=(i:number)=>n(i)*16777216+n(i+1)*65536+n(i+2)*256+n(i+3);
 let w=0,h=0;
 if(m[1]==='png'){
  if(b.length<45||b.slice(0,8)!=='\x89PNG\r\n\x1a\n'||u32(8)!==13||b.slice(12,16)!=='IHDR')return bad();
  w=u32(16);h=u32(20);
  let at=8,ended=false,hasData=false;while(at+12<=b.length){const len=u32(at),type=b.slice(at+4,at+8);if(len>b.length-at-12||type==='acTL'||type==='fcTL'||type==='fdAT')return bad();if(type==='IDAT')hasData=true;at+=12+len;if(type==='IEND'){ended=len===0&&at===b.length;break;}}
  if(!ended||!hasData)return bad();
 }else{
  if(b.length<16||n(0)!==255||n(1)!==216||n(b.length-2)!==255||n(b.length-1)!==217)return bad();
  let at=2;while(at+3<b.length){if(n(at++)!==255)return bad();while(n(at)===255)at++;const marker=n(at++);if(marker===218)break;if(marker===217||marker===0)return bad();const len=u16(at);if(len<2||at+len>b.length)return bad();
   if([192,193,194].includes(marker)){if(len<8||w||h)return bad();h=u16(at+3);w=u16(at+5);}at+=len;
  }
 }
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>cap.width||h>cap.height)return bad();
 return value;
}
