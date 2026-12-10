// CI-only preload, never imported by application code. Exercise the actual
// Next route and collector with deterministic external HTTP response bodies.
// The separate live task workflow still contacts the actual official sources.
import {access} from 'node:fs/promises';
import {join,isAbsolute} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
if(process.env.GITHUB_ACTIONS!=='true'||!process.env.LIFEOS_DATA_DIR||!isAbsolute(process.env.LIFEOS_DATA_DIR))throw Error('CI browser transport fixture only');
const gate=join(process.env.LIFEOS_DATA_DIR,'hold-kernel-collection');
const upstream=globalThis.fetch.bind(globalThis);
const github=/^https:\/\/api\.github\.com\/repos\/(openai\/codex|google-gemini\/gemini-cli)\/releases(\/latest|\?per_page=10)$/;
const chat='https://help.openai.com/en/articles/6825453-chatgpt-release-notes';
const models='https://help.openai.com/en/articles/9624314-model-release-notes';
async function held(){
 try{await access(gate);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}
}
globalThis.fetch=async(input,init)=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
 const match=github.exec(url);
 if(!match&&url!==chat&&url!==models)return upstream(input,init);
 const deadline=Date.now()+25000;
 while(await held()){
  if(Date.now()>=deadline)throw Error('CI collection gate timeout');
  init?.signal?.throwIfAborted();
  await delay(40);
 }
 init?.signal?.throwIfAborted();
 const day=new Date(Date.now()-86400000);
 if(match){
  const row={tag_name:'v9.8.7',name:'Web fixture stable',published_at:day.toISOString(),draft:false,prerelease:false,html_url:'https://github.com/'+match[1]+'/releases/tag/v9.8.7',body:'Web transport fixture release'};
  return new Response(JSON.stringify(match[2]==='/latest'?row:[row]),{headers:{'content-type':'application/json'}});
 }
 const heading=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).format(day);
 const html=url===chat?'<h1>ChatGPT Release Notes</h1><h2>'+heading+'</h2><h3>Web fixture ChatGPT update</h3>':'<h1>Model Release Notes</h1><h2>'+heading+'</h2><h3>GPT-5 model update</h3><p>Available in ChatGPT.</p>';
 return new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}});
};
