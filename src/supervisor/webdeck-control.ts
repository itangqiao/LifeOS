export type WebdeckServiceState='unmanaged'|'configuration-required'|'stopped'|'starting'|'running'|'degraded'|'stopping'|'failed'|'unavailable';
export type WebdeckServiceStatus={state:WebdeckServiceState;stage:string|null;missing:string[];checkedAt:string};
export async function webdeckControl(action:'status'|'start'|'stop'='status'):Promise<WebdeckServiceStatus>{
 const port=process.env.LIFEOS_WEBDECK_CONTROL_PORT,token=process.env.LIFEOS_WEBDECK_CONTROL_TOKEN;
 const unavailable=(state:WebdeckServiceState):WebdeckServiceStatus=>({state,stage:null,missing:[],checkedAt:new Date().toISOString()});
 if(!port||!token||!/^\d{1,5}$/.test(port)||Number(port)<1||Number(port)>65535||! /^[a-f0-9]{64}$/.test(token))return unavailable('unmanaged');
 try{
  const r=await fetch('http://127.0.0.1:'+port+'/'+action,{method:action==='status'?'GET':'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(2000)});
  if(!r.ok)return unavailable('unavailable');
  return await r.json() as WebdeckServiceStatus;
 }catch{return unavailable('unavailable');}
}
