import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {packDirectory} from '../../packages/plugin-sdk/src/package.ts';
import {businessAppRecipes} from '../modules/plugin-apps.ts';
import {WEBDECK_ID} from '../modules/webdeck-entry.ts';
import {builtinPipe} from './builtin-pipe.mjs';
import type {ActivationSnapshot, FilesystemSupervisor} from './filesystem.ts';
import {RequestError} from './web-policy.ts';

async function builtinWebdeck(rollback=false){
 const pkg=await packDirectory(resolve('plugins/webdeck/host-package'));
 const m=pkg.manifest;
 if(m.id!==WEBDECK_ID||m.version!=='0.1.1'||m.kind!=='native'||m.parent||m.dependencies.length||m.capabilities.length||m.resources.length||Object.keys(m.entrypoints).length!==1||m.entrypoints.ui!=='dist/index.html'||pkg.files.length!==1||pkg.files[0].path!==m.entrypoints.ui)throw new RequestError(409,'内置插件清单与可信入口契约不符');
 const manifest=rollback?{...m,version:'0.1.0'}:m;
 const bytes=Buffer.from(JSON.stringify({...pkg,manifest}));
 return {manifest,bytes,sha256:createHash('sha256').update(bytes).digest('hex')};
}
async function builtinDetails(s:ActivationSnapshot){
 const p=await builtinWebdeck(),installed=s.plugins.find(m=>m.id===p.manifest.id);
 return {id:p.manifest.id,availableVersion:p.manifest.version,installedVersion:installed?.version??null,canUpgrade:installed?.version==='0.1.0',canRollback:installed?.version==='0.1.1',rollbackSha256:installed?.version==='0.1.1'?(await builtinWebdeck(true)).sha256:null,token:s.token,sha256:p.sha256};
}

type Preview = {id:string; availableVersion:string; installedVersion:string|null; token:string; sha256:string};
type Registration = {
  id:string;
  alias:string;
  preview:(store:FilesystemSupervisor, snapshot:ActivationSnapshot)=>Promise<Preview>;
  optionalInCatalog?:boolean;
  install:(store:FilesystemSupervisor, token:string, sha256:string)=>Promise<unknown>;
  changeVersion?:(store:FilesystemSupervisor, token:string, sha256:string, rollback:boolean)=>Promise<unknown>;
};

async function verifiedWebdeck(sha256:string,rollback=false){
  const pkg=await builtinWebdeck(rollback);
  if(pkg.sha256!==sha256)throw new RequestError(409,'内置包已变化，请刷新');
  return pkg.bytes;
}

// Only these host-owned adapters admit local packages. Neither a recipe nor an
// uploaded manifest is a registration. Version changes are separately opt-in.
const registrations:readonly Registration[]=[
  {
    id:builtinPipe.id, alias:'knowledge-reading', optionalInCatalog:true,
    preview:(store,snapshot)=>store.readingBuiltinDetails(snapshot),
    install:(store,token,sha256)=>store.installBuiltinReading(token,sha256),
  },
  {
    id:WEBDECK_ID, alias:'webdeck',
    preview:(_,snapshot)=>builtinDetails(snapshot),
    install:async(store,token,sha256)=>store.install(await verifiedWebdeck(sha256),token),
    async changeVersion(store,token,sha256,rollback){
      const bytes=await verifiedWebdeck(sha256,rollback);
      return rollback?store.rollbackWebdeckRegistration(bytes,token):store.upgradeWebdeckRegistration(bytes,token);
    },
  },
];

export async function previewBuiltin(store:FilesystemSupervisor,alias:string){
  const registration=registrations.find(r=>r.alias===alias);
  if(!registration)throw new RequestError(400,'内置插件不可用');
  return registration.preview(store,await store.status());
}

export async function builtinCatalog(store:FilesystemSupervisor){
  const snapshot=await store.status();
  const entries=await Promise.all(businessAppRecipes.map(async({id,name})=>{
    const registration=registrations.find(r=>r.id===id);
    if(registration){
      try{
        const details=await registration.preview(store,snapshot);
        return {...details,name,mode:'trusted-local-package'};
      }catch(error){
        if(!registration.optionalInCatalog)throw error;
      }
    }
    return {id,name,mode:'operator-generated',installedVersion:snapshot.plugins.find(m=>m.id===id)?.version??null};
  }));
  return {token:snapshot.token,entries};
}

export async function applyBuiltin(store:FilesystemSupervisor,action:'builtin-install'|'builtin-upgrade'|'builtin-rollback',input:unknown){
  const invalid=new RequestError(400,action==='builtin-install'?'内置插件不可用':'升级参数无效');
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3)throw invalid;
  const {id,token,sha256}=input as Record<string,unknown>;
  const digest=/^[a-f0-9]{64}$/;
  const registration=registrations.find(r=>r.id===id);
  if(!registration||typeof token!=='string'||!digest.test(token)||typeof sha256!=='string'||!digest.test(sha256))throw invalid;
  if(action==='builtin-install')return registration.install(store,token,sha256);
  if(!registration.changeVersion)throw invalid;
  return registration.changeVersion(store,token,sha256,action==='builtin-rollback');
}
