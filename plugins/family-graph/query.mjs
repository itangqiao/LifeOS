import { lstat,readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { parseFamily,queryPair } from './src/model.ts';
async function main() {
  const [input,from,to,...extra]=process.argv.slice(2);
  if(!input||!from||!to||extra.length) throw Error('invalid arguments');
  const stat=await lstat(input);
  if(!stat.isFile()||stat.size>128*1024) throw Error('invalid input');
  const bytes=await readFile(input);
  if(bytes.length>128*1024) throw Error('invalid input');
  const calculate=createRequire(import.meta.url)('relationship.js');
  const result=queryPair(parseFamily(JSON.parse(bytes.toString('utf8'))),from,to,calculate);
  // Explicit local query; stdout contains private family details.
  console.log(JSON.stringify(result,null,2));
}
main().catch(()=>{console.error('Usage: node --experimental-strip-types plugins/family-graph/query.mjs <private.json> <from-id> <to-id>. Check input and calculator.');process.exitCode=1;});
