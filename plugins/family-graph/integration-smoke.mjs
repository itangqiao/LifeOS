import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseFamily, derive, queryPair, changeFocus } from './src/model.ts';
import { decodePackage } from '../../packages/plugin-sdk/src/package.ts';
const calculate=createRequire(import.meta.url)('relationship.js');
const raw=JSON.parse(readFileSync(new URL('./example.json',import.meta.url),'utf8'));
const result=derive(parseFamily(raw),calculate);
for (const [id, expected] of [
  ['father',/^(爸爸|父亲|爸)$/],['mother',/^(妈妈|母亲|妈)$/],
  ['grandfather',/^(外公|外祖父|姥爷)$/],['uncle',/舅/]
]) {
  const relation=result.find(x=>x.person.id===id);
  assert.ok(relation?.titles.some(t=>expected.test(t)),id+' actual titles: '+JSON.stringify(relation?.titles));
}
const family=parseFamily(raw);
const pair=queryPair(family,'ego','father',calculate);
assert.ok(pair.forward.titles.some(t=>/爸|父/.test(t)));
assert.ok(pair.reverse.titles.some(t=>/儿子|儿/.test(t)));
assert.equal(changeFocus(family,'father').people.find(p=>p.id==='grandfather').localTitle,undefined);
const pkg=decodePackage(readFileSync(process.argv[2]));
assert.equal(pkg.manifest.id,'family.graph');
const html=Buffer.from(pkg.files[0].content,'base64').toString('utf8');
assert.ok(html.includes('家公'));
assert.ok(html.includes('地域候选'));
assert.ok(html.includes('https://read01.com/M7d6d.html'));
const png=Buffer.from(html.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/)?.[1]??'','base64');
assert.ok(png.length>100&&png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
assert.ok(png.readUInt32BE(16)>0&&png.readUInt32BE(20)>0);
console.log('Real kinship calculator, Graphviz PNG and SDK package smoke passed.');
