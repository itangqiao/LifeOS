import { mkdir, readFile, rename, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { catalog } from '../catalog.ts';
import { createEngine, initialState, type State, type Request } from '../engine.ts';
const dir=process.env.LIFEOS_DATA_DIR??join(process.cwd(),'.lifeos');
const file=join(dir,'modules.json');
const engine=createEngine(catalog);
// Single-process development adapter; replace with database transactions before multi-worker deployment.
const singleton=globalThis as typeof globalThis & { __lifeosQueue?: Promise<unknown> };
export async function readState():Promise<State>{try{return JSON.parse(await readFile(file,'utf8')) as State;}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return initialState();throw e;}}
export function mutate(r:Request):Promise<State>{
  const next=(singleton.__lifeosQueue??Promise.resolve()).catch(()=>{}).then(async()=>{
    const state=engine.apply(await readState(),r); await mkdir(dir,{recursive:true,mode:0o700});
    const temp=join(dir,'modules.'+randomUUID()+'.tmp');
    try{await writeFile(temp,JSON.stringify(state,null,2),{mode:0o600});await rename(temp,file);}finally{await rm(temp,{force:true});}
    return state;
  });singleton.__lifeosQueue=next;return next;
}
export const plan=async(id:string)=>engine.uninstallPlan(await readState(),id);
