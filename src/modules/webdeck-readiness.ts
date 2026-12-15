import {webdeckOrigin} from './webdeck-entry.ts';

import type { Readiness } from '../../plugins/webdeck/core/service-contract.ts';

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
