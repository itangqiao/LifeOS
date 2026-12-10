import {planIntelligenceTask,runIntelligenceTask} from '../src/supervisor/kernel-intelligence-task.ts';
import {fixtureWithChatGPT} from '../tests/fixtures/ai-release-fixture.ts';
import assert from 'node:assert/strict';
if(process.env.GITHUB_ACTIONS!=='true'||!process.env.LIFEOS_PLUGIN_HOME)throw Error('CI fixture only');
const root=process.env.LIFEOS_PLUGIN_HOME,plan=await planIntelligenceTask(root);
const report=fixtureWithChatGPT();report.checkedAt='2026-12-10T14:00:00.000Z';
const done=await runIntelligenceTask(root,plan,async()=>report);
assert.equal(done.state,'succeeded');
console.log('Kernel task fixture published and recorded');
