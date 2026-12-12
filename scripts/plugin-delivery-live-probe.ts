import assert from 'node:assert/strict';
import {fetchDeliveryGithub} from '../src/supervisor/plugin-delivery.ts';
// Actual public GitHub; no token, no fixture, no user data or writes.
const pr=Number(process.env.DELIVERY_PR),head=process.env.DELIVERY_HEAD;
assert.ok(Number.isSafeInteger(pr)&&pr>0&&head&&/^[a-f0-9]{40}$/.test(head),'explicit PR and full expected head required');
const observed=await fetchDeliveryGithub(pr);
assert.equal(observed.pr,pr);
assert.equal(observed.head,head,'PR head changed; evidence needs a fresh run');
assert.ok(observed.runs.length>0,'no actual CI runs observed');
const steps=observed.runs.flatMap(r=>r.browserSteps??[]);
console.log(JSON.stringify({source:'actual public GitHub API',pr,head,branch:observed.branch,checkedAt:observed.checkedAt,totalRuns:observed.totalRuns,runs:observed.runs.map(r=>({id:r.id,name:r.name,status:r.status,conclusion:r.conclusion,attempt:r.attempt,stepsUnavailable:r.stepsUnavailable??false})),browserSteps:steps},null,2));
// An in-progress or missing browser result is only an observation, never a pass.
console.log('Actual GitHub delivery query passed; individual CI/browser conclusions remain independent.');
