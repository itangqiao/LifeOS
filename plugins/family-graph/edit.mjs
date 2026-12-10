import {decodeFamily,encodeFamily,applyEdits} from './src/archive.ts';
import {readPrivate,writePrivateNew} from './src/private-files.ts';
async function main() {
  const [mode,input,output,patch,...extra]=process.argv.slice(2);
  if(!input||!output||extra.length||!['export','edit'].includes(mode)||(mode==='edit'?!patch:!!patch)) throw Error('invalid command');
  const original=decodeFamily(await readPrivate(input));
  const result=mode==='edit'?applyEdits(original,JSON.parse((await readPrivate(patch)).toString('utf8'))):original;
  await writePrivateNew(output,encodeFamily(result));
  console.log('Private family archive saved. Members: '+result.people.length+', links: '+result.links.length+'.');
}
main().catch(()=>{console.error('Usage: node --experimental-strip-types plugins/family-graph/edit.mjs export <input> <new-output> OR edit <input> <new-output> <patch.json>. Check input, references and destination; existing files are not replaced.');process.exitCode=1;});
