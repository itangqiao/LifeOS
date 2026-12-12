import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),'utf8'));
const pkg=await read('./package.json'),lock=await read('./package-lock.json');
assert.equal(lock.lockfileVersion,3);
assert.equal(lock.name,pkg.name);assert.equal(lock.version,pkg.version);
assert.deepEqual(lock.packages[''].dependencies,pkg.dependencies);
assert.deepEqual(lock.packages[''].engines,pkg.engines);
const permitted=new Set(['MIT','Apache-2.0','ISC','(MIT OR CC0-1.0)']);
for(const [name,entry] of Object.entries(lock.packages)){
 if(!name)continue;
 assert.match(entry.resolved,/^https:\/\/registry\.npmjs\.org\//,name);
 assert.match(entry.integrity,/^sha512-[A-Za-z0-9+/]+={0,2}$/,name);
 assert.ok(permitted.has(entry.license),name+' unreviewed license');
 assert.equal(entry.hasInstallScript,undefined,name+' install script');
}
assert.equal(lock.packages['node_modules/pg-boss'].version,'12.41.0');
console.log('Reviewed locked dependency metadata:',Object.keys(lock.packages).length-1,'packages');
