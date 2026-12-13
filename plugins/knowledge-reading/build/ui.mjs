import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const require = createRequire(import.meta.url);
const {webpack} = require('next/dist/compiled/webpack/webpack');
const out = resolve(process.argv[2]);
await mkdir(out);
const compiler = webpack({
  context:import.meta.dirname,mode:'production',devtool:false,target:'web',entry:'./mount.mjs',
  resolve:{extensions:['.tsx','.ts','.mjs','.js'],fullySpecified:false},
  performance:{maxAssetSize:1048576,maxEntrypointSize:1048576},optimization:{minimize:false},experiments:{css:true},output:{path:out,filename:'ui.js',cssFilename:'ui.css'},
  module:{rules:[
    {test:/\.mjs$/,resolve:{fullySpecified:false}},
    {test:/\.tsx?$/,loader:resolve(import.meta.dirname,'transpile.cjs')},
    {test:/\.module\.css$/,type:'css/module',parser:{namedExports:false}}
  ]},
});
try {
 const result = await new Promise((ok,fail)=>compiler.run((error,stats)=>error?fail(error):ok(stats)));
 if(result.hasErrors()||result.hasWarnings()) throw Error(result.toString({all:false,errors:true,warnings:true}));
} finally {await new Promise((ok,fail)=>compiler.close(err=>err?fail(err):ok()));}
const files={};
for(const file of ['ui.js','ui.css']){
 const bytes=await readFile(resolve(out,file));
 files[file]={bytes:bytes.length,integrity:'sha384-'+createHash('sha384').update(bytes).digest('base64')};
}
await writeFile(resolve(out,'integrity.json'),JSON.stringify(files,null,2)+'\n');
console.log(files);
