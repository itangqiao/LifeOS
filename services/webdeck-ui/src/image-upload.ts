import {validateImage,imageLimits,type ImageKind} from '../../../plugins/webdeck/core/images.ts';
export async function compressImage(file:File,kind:ImageKind):Promise<string>{
 if(file.size>10*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择 10 MiB 以下的 PNG/JPEG/WebP 图片');
 const bitmap=await createImageBitmap(file);try{
  if(bitmap.width*bitmap.height>40_000_000)throw Error('原图像素过多');
  const cap=imageLimits[kind],scale=Math.min(1,cap.width/bitmap.width,cap.height/bitmap.height);
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(bitmap.width*scale));canvas.height=Math.max(1,Math.floor(bitmap.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('无法处理图片');
  if(kind==='wallpaper'){ctx.fillStyle='#18202b';ctx.fillRect(0,0,canvas.width,canvas.height);}
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const formats=kind==='icon'?['image/png','image/jpeg']:['image/jpeg'];
  for(const format of formats)for(const quality of [0.88,0.72,0.55,0.4]){const value=canvas.toDataURL(format,quality);try{const valid=validateImage(value,kind);if(valid)return valid;}catch{/* try smaller encoding */}}
  throw Error('压缩后仍超限，请选择较小图片');
 }finally{bitmap.close();}
}
