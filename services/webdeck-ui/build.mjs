import {build} from 'esbuild';import {mkdir,writeFile,readFile} from 'node:fs/promises';import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
// Temporary isolated build adapter. Use its frozen dependencies even when the root has React installed.
const pinned=Object.fromEntries(['react','react-dom','@dnd-kit/core','@dnd-kit/sortable','@dnd-kit/utilities'].map(name=>[name,fileURLToPath(new URL('./node_modules/'+name,import.meta.url))]));
const dir=new URL('./dist/',import.meta.url);await mkdir(dir,{recursive:true});
await build({entryPoints:['src/main.tsx'],bundle:true,alias:pinned,minify:true,jsx:'automatic',platform:'browser',define:{'process.env.NODE_ENV':'"production"'},outfile:'dist/app.js'});
await writeFile(new URL('index.html',dir),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LifeOS WebDeck</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js" defer></script></html>');
const license=await readFile(new URL('../../plugins/webdeck/vendor/homarr-grid/LICENSE',import.meta.url),'utf8');const source=await readFile(new URL('../../plugins/webdeck/vendor/homarr-grid/SOURCE.md',import.meta.url),'utf8');await writeFile(new URL('homarr-grid.txt',dir),source+'\n\n'+license);
const bytes=await readFile(new URL('app.js',dir));const gzip=gzipSync(bytes).length;console.log('WebDeck W2 bundle gzip bytes:',gzip);if(gzip>150*1024)throw Error('initial JS budget exceeded');
