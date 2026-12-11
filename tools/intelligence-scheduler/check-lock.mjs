import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const lock=JSON.parse(await readFile(new URL('./package-lock.json',import.meta.url),'utf8'));
const pkg=JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8'));
assert.deepEqual(lock.packages[''].dependencies,pkg.dependencies);
const allowed=new Set(['MIT','ISC','Apache-2.0','(MIT OR CC0-1.0)']);
for(const [path,row] of Object.entries(lock.packages)){
 if(!path)continue;
 assert.ok(row.resolved.startsWith('https://registry.npmjs.org/'),path);
 assert.match(row.integrity,/^sha512-[A-Za-z0-9+/]+={0,2}$/);
 assert.ok(allowed.has(row.license),path+': unreviewed license');
 assert.equal(row.hasInstallScript,undefined,path+': unexpected install script');
}
assert.equal(lock.packages['node_modules/pg-boss'].version,'12.41.0');
console.log('Locked registry, integrity metadata and license allowlist:',Object.keys(lock.packages).length-1,'packages');
