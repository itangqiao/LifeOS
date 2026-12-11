import { localManagedTools } from '../src/supervisor/managed-tools.ts';
import { runLocalOffline } from '../src/supervisor/oci-adapter.ts';
const [image,pluginId]=process.argv.slice(2);
if(process.env.GITHUB_ACTIONS!=='true'||!image||!['ci.active-stop','ci.active-crash','managed.ci-crash','managed.ci-stop','managed.ci-service'].includes(pluginId))throw Error('CI fixture only');
const manifest={apiVersion:1,id:pluginId,name:'Active OCI fixture',version:'0.1.0',kind:'tool',dependencies:[],entrypoints:{service:'dist/worker'},capabilities:[],resources:[]};
const approval={pluginId,version:manifest.version,image,profile:'offline-tool-v1'};
const result=pluginId.startsWith('managed.')?await localManagedTools().run(pluginId):await runLocalOffline(manifest,approval,60000);
console.log(JSON.stringify({runId:result.runId,exitCode:result.exitCode,cleaned:result.cleaned}));
