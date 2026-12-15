import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Strict allowlist: unknown paths, deletions, renames, missing history and manual runs stay full.
export function classifyChanges(entries){
 const full={level:'L3',kind:'full',delivery:true};
 if(!Array.isArray(entries)||!entries.length||entries.some(e=>!Array.isArray(e)||e.length!==2||!['A','M'].includes(e[0])||typeof e[1]!=='string'||!e[1]||e[1].includes('..')))return full;
 const paths=entries.map(e=>e[1]);
 const doc=p=>/^(?:AGENTS|README|ROADMAP|CHANGELOG)\.md$/.test(p)||/^docs\/[^\\\r\n]+\.md$/.test(p);
 const css=p=>['app/globals.css','plugins/network-diagnostics/ui/network-visuals.module.css','src/features/plugin-management/components/plugin-delivery-center.module.css','src/features/plugin-management/components/plugin-lifecycle.module.css','src/features/plugin-management/components/plugin-workspace.module.css'].includes(p);
 const display=p=>['plugins/network-diagnostics/ui/network-visuals.tsx','plugins/network-diagnostics/ui/network-region-evidence.tsx'].includes(p);
 const delivery=paths.some(p=>/plugin-delivery|delivery-live-probe/.test(p)||p==='.github/workflows/ci.yml'||p.startsWith('src/supervisor/')||p.startsWith('packages/')||p==='package.json'||p==='pnpm-lock.yaml');
 if(paths.every(doc))return {level:'L1',kind:'docs',delivery:false};
 if(paths.every(p=>doc(p)||css(p)))return {level:'L1',kind:'visual',delivery};
 if(paths.every(p=>doc(p)||css(p)||display(p)))return {level:'L2',kind:'display',delivery};
 return {level:'L3',kind:'full',delivery};
}

export function detectScope(base, event){
 if(event==='workflow_dispatch'||!(/^[0-9a-f]{40}$/i.test(base??''))||/^0+$/.test(base))return classifyChanges([]);
 try{
  execFileSync('git',['merge-base','--is-ancestor',base,'HEAD'],{stdio:'ignore'});
  const raw=execFileSync('git',['diff','--name-status','--no-renames','-z',base,'HEAD'],{encoding:'utf8',maxBuffer:16*1024*1024});
  const fields=raw.split('\0');if(fields.pop()!==''||fields.length%2!==0)return classifyChanges([]);
  const entries=[];for(let i=0;i<fields.length;i+=2)entries.push([fields[i],fields[i+1]]);
  return classifyChanges(entries);
 }catch(e){console.warn('Scope unavailable; keeping full CI:',e.message);return classifyChanges([]);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=detectScope(process.env.LIFEOS_CI_BASE,process.env.GITHUB_EVENT_NAME);
 console.log('CI scope:',JSON.stringify(result));
 if(process.env.GITHUB_OUTPUT)appendFileSync(process.env.GITHUB_OUTPUT,Object.entries(result).map(([k,v])=>k+'='+v+'\n').join(''));
}
