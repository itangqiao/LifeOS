import {webdeckOrigin} from './webdeck-entry.ts';

export const statusCopy = {
 checking: '正在检查网页收藏入口…',
 denied: '入口未获授权，请检查插件是否启用及工作台访问权限。',
 missing: '尚未配置有效的 LifeOS HTTPS 工作台，请检查工作台地址和证书。',
 mismatch: '当前地址与配置不符，请从原先配置的 HTTPS 工作台进入。',
 unavailable: '暂时无法读取插件状态，请检查工作台连接后重试。',
 offline: '网页收藏服务未响应，请在插件管理中检查服务状态后重试。',
 ready: '网页收藏入口就绪',
};
export type Readiness = keyof typeof statusCopy;

// The host probe verifies routing, not a signed-in session or database access.
export async function probeWebdeck(origin:string, signal:AbortSignal, get:typeof fetch=fetch):Promise<Readiness>{
 const options:RequestInit={cache:'no-store',signal,redirect:'error',mode:'same-origin'};
 let checkingHost=false;
 try{
  const entry=await get('/api/webdeck/entry',options);
  if(entry.status===403)return 'denied';
  if(!entry.ok)return 'unavailable';
  const config=await entry.json();
  if(config?.mode==='configuration-required')return 'missing';
  if(config?.mode!=='native-host')return 'unavailable';
  const parent=webdeckOrigin(config.parent);
  if(!parent)return 'missing';
  if(parent!==origin)return 'mismatch';
  checkingHost=true;
  const host=await get('/api/webdeck/native-status',options);
  return host.ok&&(await host.json())?.mode==='native-host'?'ready':'offline';
 }catch{return checkingHost?'offline':'unavailable';}
}
