import {policy} from './policy.ts';

// Same privileges as the existing built-in React component. Never pass user-controlled URLs.
const active = new WeakSet<HTMLElement>();
export function attachBuiltinUi(container:HTMLElement,revision:string,failed:()=>void){
  if(!/^[a-f0-9]{64}$/.test(revision)){failed();return ()=>{};}
  const suffix='?activationRevision='+revision;
  if(active.has(container))throw Error('already mounted');
  active.add(container);
  const frame=document.createElement('div'),target=document.createElement('div');
  frame.dataset.lifeosTrustedUi='';target.dataset.uiRoot='';
  const css=document.createElement('link'), script=document.createElement('script');
  let live=true;
  const dispose=()=>{
    if(!live)return;
    live=false;
    css.onload=css.onerror=script.onload=script.onerror=null;
    script.dispatchEvent(new Event('lifeos:detach'));
    frame.remove();active.delete(container);
  };
  const fail=()=>{if(live){dispose();failed();}};
  css.rel='stylesheet';css.integrity=policy.style.integrity;css.href=policy.style.url+suffix;
  css.onerror=fail;
  css.onload=()=>{
    if(!live||!frame.isConnected)return;
    script.integrity=policy.script.integrity;script.src=policy.script.url+suffix;
    script.onerror=fail;
    script.onload=()=>{if(!target.hasAttribute('data-ui-active'))fail();};
    frame.append(script);
  };
  frame.append(target,css);
  container.append(frame);
  return dispose;
}
