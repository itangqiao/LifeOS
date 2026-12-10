import { lstat, readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { parseFamily, derive, changeFocus } from './src/model.ts';
import { familyDot, buildFamilyPackage } from './src/report.ts';

async function main() {
  const [input,output,...extra]=process.argv.slice(2);
  if(!input||!output||(extra.length!==0&&(extra.length!==2||extra[0]!=='--focus'))||!output.endsWith('.lifeos-plugin')) throw Error('Usage: node --experimental-strip-types plugins/family-graph/generate.mjs <private.json> <output.lifeos-plugin> [--focus ID]');
  const stat=await lstat(input);
  if(!stat.isFile()||stat.size>128*1024) throw Error('invalid input file');
  const bytes=await readFile(input);
  if(bytes.length>128*1024) throw Error('input too large');
  const original=parseFamily(JSON.parse(bytes.toString('utf8')));
  const family=extra.length?changeFocus(original,extra[1]):original;
  const calculate=createRequire(import.meta.url)('relationship.js');
  if(typeof calculate!=='function') throw Error('relationship.js unavailable');
  const relations=derive(family,calculate);
  const png=execFileSync('dot',['-Tpng'],{input:familyDot(family),timeout:10000,maxBuffer:1_300_000,stdio:['pipe','pipe','ignore']});
  const manifest=JSON.parse(await readFile(new URL('./manifest.json',import.meta.url),'utf8'));
  const pkg=buildFamilyPackage(family,relations,png,manifest);
  const path=resolve(output);
  await mkdir(dirname(path),{recursive:true,mode:0o700});
  await writeFile(path,JSON.stringify(pkg),{flag:'wx',mode:0o600});
  console.log('Family snapshot generated locally: '+family.people.length+' members.');
}
main().catch(()=>{console.error('Family snapshot failed. Check input schema, private output path, relationship.js and Graphviz installation. No personal data printed.');process.exitCode=1;});
