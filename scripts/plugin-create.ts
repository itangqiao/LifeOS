import { mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { parseManifest } from '../packages/plugin-sdk/src/index.ts';
export async function scaffold(root:string,id:string,name:string){
  const manifest=parseManifest({apiVersion:1,id,name,version:'0.1.0',kind:'native',dependencies:[],entrypoints:{ui:'dist/index.html'},capabilities:[],resources:[]});
  const dir=resolve(root,manifest.id);
  await mkdir(dir); // exclusive; existing directories are never overwritten
  try{
    await mkdir(join(dir,'dist'));
    await writeFile(join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
    await writeFile(join(dir,'dist/index.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>LifeOS plugin</title><main><h1>LifeOS 插件示例</h1><p>独立静态界面；请按插件规范扩展。</p></main></html>\n',{flag:'wx'});
    await writeFile(join(dir,'README.md'),'# LifeOS plugin\n\n本地示范插件。遵循 docs/PLUGIN_SPEC.md；dist/ 为独立构建产物，禁止放入密钥或个人数据。\n',{flag:'wx'});
    return dir;
  }catch(e){await rm(dir,{recursive:true,force:true});throw e;}
}
async function main(){
  const [id,name,...extra]=process.argv.slice(2);
  if(!id||!name||extra.length)throw new Error('Usage: pnpm plugin:create <id> <name>');
  console.log(await scaffold(resolve('plugins'),id,name));
}
import { pathToFileURL } from 'node:url';
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(e.message);process.exitCode=1;});
