import { readFile,writeFile } from 'node:fs/promises';
import { buildIntelligencePackage } from '../plugins/ai-intelligence/src/report.ts';
import { fixtureReport } from '../tests/fixtures/ai-release-fixture.ts';
const output=process.argv[2];
if(process.env.GITHUB_ACTIONS!=='true'||!output)throw Error('CI fixture only');
const manifest=JSON.parse(await readFile(new URL('../plugins/ai-intelligence/manifest.json',import.meta.url),'utf8'));
await writeFile(output,JSON.stringify(buildIntelligencePackage(fixtureReport(),manifest)),{flag:'wx'});
