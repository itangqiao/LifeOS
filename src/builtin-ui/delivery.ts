import {createHash} from 'node:crypto';
import {uiTarget} from './legacy-trust.ts';
import {lstat,realpath} from 'node:fs/promises';
import {join} from 'node:path';
import {checkLocalRequest} from '../supervisor/web-policy.ts';
import {FilesystemSupervisor} from '../supervisor/filesystem.ts';
import {setTimeout as delay} from 'node:timers/promises';
import {CATALOG_WRITE_LOCK_NAME,withCatalogWriteLock} from '../supervisor/catalog-write-lock.ts';
import {openReadingRuntime} from '../supervisor/builtin-pipe.mjs';
import {policy} from './policy.ts';

const key=createHash('sha256').update(policy.id).digest('hex');
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const deny=(status:number)=>new Response(null,{status,headers});

// Only acquisition of the shared outer lock can be retried. Once inside, never
// repeat the read or turn validation errors into a retry. Never clear a peer lock.
async function readUnderLock(base:string,signal:AbortSignal,read:()=>Promise<Response>){
  const deadline=performance.now()+500;
  for(let n=0;n<26&&!signal.aborted&&performance.now()<deadline;n++){
    let entered=false;
    try{
      return await withCatalogWriteLock(base,async()=>{entered=true;return read();});
    }catch(error){
      const message=error instanceof Error?error.message:'';
      if(message==='store locked; inspect previous operation before recovery')return deny(503);
      if(entered||message!=='store locked; catalog write coordination active or stale; inspect before recovery')
        return deny(404);
      try{
        if(!(await lstat(join(base,CATALOG_WRITE_LOCK_NAME))).isDirectory())return deny(503);
      }catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')return deny(503);}
      const left=deadline-performance.now();
      if(left<=0||n===25)break;
      await delay(Math.min(20,left));
    }
  }
  return deny(503);
}

// Same-origin requests for two reviewed first-party files, never arbitrary uploads.
export async function builtinUiResponse(request:Request){
  const {pathname,search}=new URL(request.url);
  const asset=pathname===policy.script.url?policy.script:pathname===policy.style.url?policy.style:null;
  if(!asset||request.method!=='GET')return deny(404);
  try{checkLocalRequest(request.headers,false);}catch{return deny(403);}
  if(request.headers.get('sec-fetch-site')!=='same-origin'||
     request.headers.get('sec-fetch-dest')!==(asset===policy.script?'script':'style'))return deny(403);
  const expected=/^\?activationRevision=([a-f0-9]{64})$/.exec(search)?.[1];
  if(!expected)return deny(400);
  const base=process.env.LIFEOS_PLUGIN_HOME??'.lifeos/plugin-store';
  const store=new FilesystemSupervisor(base,undefined,undefined,500);
  return readUnderLock(base,request.signal,async()=>{
      // The opaque key is an equality guard, not authorization. Both the current
      // effective state and the installed worker are verified under the same lock.
      const active=(await store.status()).statuses.find(r=>r.manifest.id===policy.id);
      if(!active?.effective)return deny(403);
      if(active.activationRevision!==expected)return deny(409);
      const row=(await store.catalogWriteRecords()).find(r=>r.manifest.id===policy.id);
      if(!row||row.source!=='static'||!row.desiredEnabled||row.manifest.version!==policy.version||
        row.manifest.kind!=='native'||row.manifest.parent||row.manifest.dependencies.length||
        row.manifest.capabilities.length)return deny(403);
      const installation=join(await realpath(base),'installed',key);
      // Revalidate the actual host-pinned worker and installation UUID. No launch, recovery or archive access.
      await openReadingRuntime(join(installation,'runtime'),row.revision);
      const target=await uiTarget(installation);
      if(!target.ready)return deny(409);
      const bytes=asset===policy.script?target.assets.script:target.assets.style;
      return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':
        asset===policy.script?'text/javascript; charset=utf-8':'text/css; charset=utf-8'}});
  });
}
