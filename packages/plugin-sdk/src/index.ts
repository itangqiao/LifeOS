/**
 * Versioned declaration contract only: validation neither grants permissions
 * nor installs, executes, or removes plugin code.
 */
export const SDK_API_VERSION = 1 as const;
export const pluginKinds = ['native','service','tool','composite'] as const;
export const resourceKinds = ['file','cache','config','secret','job','process','database'] as const;
export const capabilities = ['tasks.submit','events.publish','events.subscribe','data.own','notifications.publish'] as const;
export type PluginKind = typeof pluginKinds[number];
export type ResourceKind = typeof resourceKinds[number];
export type Capability = typeof capabilities[number];
export type Resource = { kind: ResourceKind; key: string; retention: 'runtime' | 'business' };
export type PluginManifest = {
  apiVersion: typeof SDK_API_VERSION;
  id: string;
  name: string;
  version: string;
  kind: PluginKind;
  parent?: string;
  dependencies: { id: string; version: string }[];
  entrypoints: { ui?: string; service?: string };
  capabilities: Capability[];
  resources: Resource[];
};
export class ManifestError extends Error {
  constructor(message: string) { super(message); this.name='ManifestError'; }
}
const ID = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;
const KEY = /^[a-z][a-z0-9-]*$/;
const VERSION = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const RESERVED = new Set(['core','kernel','supervisor','constructor','prototype','__proto__']);
const fail = (path:string, reason:string):never => { throw new ManifestError(path+': '+reason); };
function record(value:unknown,path:string,keys:readonly string[]):Record<string,unknown> {
  if(!value||typeof value!=='object'||Array.isArray(value))return fail(path,'expected an object');
  if(Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)return fail(path,'expected a plain object');
  const result=value as Record<string,unknown>;
  for(const key of Object.keys(result))if(!keys.includes(key))fail(path+'.'+key,'unknown field');
  return result;
}
function str(value:unknown,path:string,pattern?:RegExp,max=128):string {
  if(typeof value!=='string'||!value.trim()||value!==value.trim()||value.length>max||(pattern&&!pattern.test(value)))return fail(path,'invalid string');
  return value;
}
function id(value:unknown,path:string):string {
  const v=str(value,path,ID,96);
  if(v.split('.').some(x=>RESERVED.has(x)))return fail(path,'reserved ID segment');
  return v;
}
function oneOf<const T extends readonly string[]>(value:unknown,path:string,values:T):T[number] {
  if(typeof value!=='string'||!values.includes(value))return fail(path,'unsupported value');
  return value as T[number];
}
function array(value:unknown,path:string):unknown[] {
  if(!Array.isArray(value)||value.length>128)return fail(path,'expected an array of at most 128 entries');
  return value;
}
function unique(values:string[],path:string){if(new Set(values).size!==values.length)fail(path,'duplicate entry');}
function entry(value:unknown,path:string):string {
  // Only literal package-relative POSIX paths, not URL, shell, traversal or drive paths.
  const v=str(value,path,undefined,240);
  if(!v.split('/').every(p=>/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(p)))return fail(path,'unsafe package-relative entrypoint');
  return v;
}
export function parseManifest(input:unknown):PluginManifest {
  const m=record(input,'manifest',['apiVersion','id','name','version','kind','parent','dependencies','entrypoints','capabilities','resources']);
  if(m.apiVersion!==SDK_API_VERSION)fail('apiVersion','unsupported SDK API version');
  const pluginId=id(m.id,'id');
  const parent=m.parent===undefined?undefined:id(m.parent,'parent');
  if(parent===pluginId)fail('parent','cannot reference self');
  const dependencies=array(m.dependencies,'dependencies').map((v,i)=>{
    const path='dependencies['+i+']',d=record(v,path,['id','version']);
    const depId=id(d.id,path+'.id');
    if(depId===pluginId||depId===parent)fail(path+'.id','self or duplicate parent dependency');
    return {id:depId,version:str(d.version,path+'.version',VERSION)};
  });
  unique(dependencies.map(d=>d.id),'dependencies');
  const kind=oneOf(m.kind,'kind',pluginKinds);
  const e=record(m.entrypoints,'entrypoints',['ui','service']);
  const entrypoints={...(e.ui!==undefined?{ui:entry(e.ui,'entrypoints.ui')}:{ }),...(e.service!==undefined?{service:entry(e.service,'entrypoints.service')}:{ })};
  if(kind==='composite'&&Object.keys(entrypoints).length)fail('entrypoints','composite plugins only group other plugins');
  if(kind!=='composite'&&!Object.keys(entrypoints).length)fail('entrypoints','at least one entrypoint required');
  if((kind==='tool'||kind==='service')&&!entrypoints.service)fail('entrypoints.service','required for tool or service');
  const caps=array(m.capabilities,'capabilities').map((v,i)=>oneOf(v,'capabilities['+i+']',capabilities));
  unique(caps,'capabilities');
  const resources=array(m.resources,'resources').map((v,i):Resource=>{
    const path='resources['+i+']',r=record(v,path,['kind','key','retention']);
    const kind=oneOf(r.kind,path+'.kind',resourceKinds);
    const key=str(r.key,path+'.key',KEY,64);
    const retention=oneOf(r.retention,path+'.retention',['runtime','business'] as const);
    if(kind==='database'&&retention!=='business')fail(path+'.retention','database must require explicit business-data deletion');
    if(retention==='business'&&!['database','file'].includes(kind))fail(path+'.retention','only database and file may be retained as business data');
    return {kind,key,retention};
  });
  unique(resources.map(r=>r.kind+':'+r.key),'resources');
  return {apiVersion:SDK_API_VERSION,id:pluginId,name:str(m.name,'name',undefined,100),version:str(m.version,'version',VERSION),kind,...(parent?{parent}:{}),dependencies,entrypoints,capabilities:caps,resources};
}
/** A logical resource identity, never a filesystem path or SQL identifier. */
export function resourceIdentity(pluginId:string,resource:Resource):string {
  return id(pluginId,'owner')+':'+oneOf(resource.kind,'resource.kind',resourceKinds)+':'+str(resource.key,'resource.key',KEY,64);
}
/** Validate a complete manifest set and return dependencies-first activation order. */
export function validateManifestSet(inputs:readonly unknown[]):PluginManifest[] {
  const parsed=inputs.map(parseManifest);
  const byId=new Map(parsed.map(m=>[m.id,m]));
  if(byId.size!==parsed.length)fail('catalog','duplicate plugin ID');
  const visited=new Set<string>(),visiting=new Set<string>(),ordered:PluginManifest[]=[];
  function visit(m:PluginManifest){
    if(visiting.has(m.id))fail('catalog','circular dependency: '+m.id);
    if(visited.has(m.id))return;
    visiting.add(m.id);
    if(m.parent){const p=byId.get(m.parent);if(!p)throw new ManifestError('missing parent: '+m.parent);visit(p);}
    for(const d of m.dependencies){
      const dep=byId.get(d.id);if(!dep)throw new ManifestError('missing dependency: '+d.id);
      if(dep.version!==d.version)fail(m.id,'dependency version mismatch: '+d.id+' expected '+d.version);
      visit(dep);
    }
    visiting.delete(m.id);visited.add(m.id);ordered.push(m);
  }
  parsed.forEach(visit);
  return ordered;
}
