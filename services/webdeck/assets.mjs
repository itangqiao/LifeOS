import {readFile} from 'node:fs/promises';
const root=new URL('../webdeck-ui/dist/',import.meta.url);
export async function loadWebDeckAssets(){
 const entries=[['/','index.html','text/html; charset=utf-8'],['/app.js','app.js','text/javascript; charset=utf-8'],['/app.css','app.css','text/css; charset=utf-8'],['/licenses/homarr-grid.txt','homarr-grid.txt','text/plain; charset=utf-8']];
 return new Map(await Promise.all(entries.map(async([url,file,type])=>[url,{type,body:await readFile(new URL(file,root))}])));
}
