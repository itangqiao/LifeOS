import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { derive, changeFocus, memoizeCalculator } from './src/model.ts';
import { familyDot, buildFamilyPackage } from './src/report.ts';

import { decodeFamily } from './src/archive.ts';
import { readPrivate, writePrivateNew } from './src/private-files.ts';
async function main() {
  const [input,output,...extra]=process.argv.slice(2);
  if(!input||!output||(extra.length!==0&&(extra.length!==2||extra[0]!=='--focus'))||!output.endsWith('.lifeos-plugin')) throw Error('Usage: node --experimental-strip-types plugins/family-graph/generate.mjs <private.json> <output.lifeos-plugin> [--focus ID]');
  const original=decodeFamily(await readPrivate(input));
  const family=extra.length?changeFocus(original,extra[1]):original;
  const engine=createRequire(import.meta.url)('relationship.js');
  if(typeof engine!=='function') throw Error('relationship.js unavailable');
  const calculate=memoizeCalculator(engine);
  const relations=derive(family,calculate);
  const reverse=new Map();
  for(const person of family.people) if(person.id!==family.focus) reverse.set(person.id,derive(changeFocus(original,person.id),calculate,family.focus)[0]);
  const png=execFileSync('dot',['-Tpng'],{input:familyDot(family),timeout:10000,maxBuffer:1_300_000,stdio:['pipe','pipe','ignore']});
  const manifest=JSON.parse(await readFile(new URL('./manifest.json',import.meta.url),'utf8'));
  const pkg=buildFamilyPackage(family,relations,png,manifest,reverse);
  await writePrivateNew(output,Buffer.from(JSON.stringify(pkg)),12*1024*1024);
  console.log('Family snapshot generated locally: '+family.people.length+' members.');
}
main().catch(()=>{console.error('Family snapshot failed. Check input schema, private output path, relationship.js and Graphviz installation. No personal data printed.');process.exitCode=1;});
