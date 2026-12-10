import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { planOfflineRuntime } from '../src/supervisor/runtime-policy.ts';
const image=process.argv[2];if(!image||process.env.GITHUB_ACTIONS!=='true')throw Error('CI fixture only');
const manifest={apiVersion:1,id:'ci.isolation',name:'Isolation fixture',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
const plan=planOfflineRuntime(manifest,{pluginId:manifest.id,version:manifest.version,image,profile:'offline-tool-v1'});
// Only CI uses this fixed command override to test the policy from inside a trusted BusyBox image.
const checks="set -eu; test \"$(id -u)\" = 65532; test \"$(id -g)\" = 65532; grep -Eq '^CapEff:[[:space:]]+0+$' /proc/self/status; grep -Eq '^NoNewPrivs:[[:space:]]+1$' /proc/self/status; test -z \"$(ip route)\"; test ! -e /var/run/docker.sock; grep -Eq '^[^ ]+ / [^ ]+ ro(,| )' /proc/mounts; touch /tmp/lifeos-check; test -f /tmp/lifeos-check; echo isolation-fixture-passed";
const out=execFileSync(process.env.LIFEOS_DOCKER_BIN??'/usr/bin/docker',[...plan.args,'sh','-c',checks],{encoding:'utf8',timeout:30000,maxBuffer:65536});
assert.match(out,/isolation-fixture-passed/);
console.log('OCI in-container policy isolation smoke passed');
