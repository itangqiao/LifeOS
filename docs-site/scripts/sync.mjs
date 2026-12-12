import { readFile, writeFile, mkdir, rm, realpath, lstat } from 'node:fs/promises';
import { dirname, resolve, relative, posix, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const app = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(app, '..');
const out = resolve(app, 'content');
const files = [
  "README.md",
  "docs/PRODUCT.md",
  "docs/SETUP.md",
  "docs/ARCHITECTURE.md",
  "docs/PLUGIN_SPEC.md",
  "docs/UI_GUIDELINES.md",
  "ROADMAP.md",
  "docs/TESTING.md"
];
const route = file => file === 'README.md' ? 'index.md' : file;
const sources = [];
for (const file of files) {
  const path = resolve(root, file);
  const actual = await realpath(path);
  if (!actual.startsWith(root + sep) || actual !== path || !(await lstat(path)).isFile()) throw Error('Unsafe source: ' + file);
  const raw = await readFile(path, 'utf8');
  const match = raw.match(/^# ([^\r\n]+)\r?\n/);
  if (!match) throw Error('Missing leading title: ' + file);
  sources.push({file, title:match[1].trim(), body:raw.slice(match[0].length)});
}
// Only generated content is replaced; never write to source Markdown.
try { if ((await lstat(out)).isSymbolicLink()) throw Error('Generated content is a symlink'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
await rm(out,{recursive:true,force:true});
for (const {file,title,body} of sources) {
  const target = resolve(out,route(file));
  await mkdir(dirname(target),{recursive:true});
  // Keep plain .md (not executable MDX); generate only frontmatter.
  await writeFile(target,'---\ntitle: '+JSON.stringify(title)+'\n---\n'+body);
}
await writeFile(resolve(out,'meta.json'),JSON.stringify({pages:['index',...files.filter(f=>!f.includes('/')&&f!=='README.md').map(f=>f.slice(0,-3)),'docs']},null,2));
await writeFile(resolve(out,'docs/meta.json'),JSON.stringify({title:'项目文档',pages:files.filter(f=>f.startsWith('docs/')).map(f=>f.slice(5,-3))},null,2));
console.log('Prepared '+sources.length+' Markdown documents from canonical sources.');
