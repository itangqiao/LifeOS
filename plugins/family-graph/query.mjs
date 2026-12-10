
import { createRequire } from 'node:module';
import { queryPair } from './src/model.ts';
import { decodeFamily } from './src/archive.ts';
import { readPrivate } from './src/private-files.ts';
async function main() {
  const [input,from,to,...extra]=process.argv.slice(2);
  if(!input||!from||!to||extra.length) throw Error('invalid arguments');
  const original=decodeFamily(await readPrivate(input));
  const calculate=createRequire(import.meta.url)('relationship.js');
  const result=queryPair(original,from,to,calculate);
  // Explicit local query; stdout contains private family details.
  console.log(JSON.stringify(result,null,2));
}
main().catch(()=>{console.error('Usage: node --experimental-strip-types plugins/family-graph/query.mjs <private.json> <from-id> <to-id>. Check input and calculator.');process.exitCode=1;});
