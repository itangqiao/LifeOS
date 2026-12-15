import {builtinApps, businessAppRecipes} from '../modules/plugin-apps.ts';
import {builtinPipe} from './builtin-pipe.mjs';
import type {ActivationSnapshot, FilesystemSupervisor} from './filesystem.ts';
import {RequestError} from './web-policy.ts';
import {previewWebdeck, verifiedWebdeck} from './webdeck-registration.ts';

type Reader = Pick<FilesystemSupervisor, 'status' | 'readingBuiltinDetails'>;
type Writer = Pick<FilesystemSupervisor, 'install' | 'installBuiltinReading' |
  'upgradeWebdeckRegistration' | 'rollbackWebdeckRegistration'>;
type Preview = {id:string; availableVersion:string; installedVersion:string|null; token:string; sha256:string};
type Registration = {
  id:(typeof builtinApps)[keyof typeof builtinApps]['id'];
  alias:string;
  preview:(store:Reader, snapshot:ActivationSnapshot)=>Promise<Preview>;
  optionalInCatalog:boolean;
  install:(store:Writer, token:string, sha256:string)=>Promise<unknown>;
  changeVersion?:(store:Writer, token:string, sha256:string, rollback:boolean)=>Promise<unknown>;
};

// Only these host-owned adapters admit local packages. Neither a recipe nor an
// uploaded manifest is a registration. Version changes are separately opt-in.
const registrations:readonly Registration[]=[
  {
    id:builtinPipe.id, alias:'knowledge-reading', optionalInCatalog:builtinApps.reading.optionalInCatalog,
    preview:(store,snapshot)=>store.readingBuiltinDetails(snapshot),
    install:(store,token,sha256)=>store.installBuiltinReading(token,sha256),
  },
  {
    id:builtinApps.webdeck.id, alias:'webdeck', optionalInCatalog:builtinApps.webdeck.optionalInCatalog,
    preview:(_,snapshot)=>previewWebdeck(snapshot),
    install:async(store,token,sha256)=>store.install(await verifiedWebdeck(sha256),token),
    async changeVersion(store,token,sha256,rollback){
      const bytes=await verifiedWebdeck(sha256,rollback);
      return rollback?store.rollbackWebdeckRegistration(bytes,token):store.upgradeWebdeckRegistration(bytes,token);
    },
  },
];

export async function previewBuiltin(store:Reader,alias:string){
  const registration=registrations.find(r=>r.alias===alias);
  if(!registration)throw new RequestError(400,'内置插件不可用');
  return registration.preview(store,await store.status());
}

export async function builtinCatalog(store:Reader){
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

export async function applyBuiltin(store:Writer,action:'builtin-install'|'builtin-upgrade'|'builtin-rollback',input:unknown){
  const invalid=new RequestError(400,action==='builtin-install'?'内置插件不可用':'升级参数无效');
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==3||
      !['id','token','sha256'].every(key=>Object.hasOwn(input,key)))throw invalid;
  const {id,token,sha256}=input as Record<string,unknown>;
  const digest=/^[a-f0-9]{64}$/;
  const registration=registrations.find(r=>r.id===id);
  if(!registration||typeof token!=='string'||!digest.test(token)||typeof sha256!=='string'||!digest.test(sha256))throw invalid;
  if(action==='builtin-install')return registration.install(store,token,sha256);
  if(!registration.changeVersion||(action!=='builtin-upgrade'&&action!=='builtin-rollback'))throw invalid;
  return registration.changeVersion(store,token,sha256,action==='builtin-rollback');
}
