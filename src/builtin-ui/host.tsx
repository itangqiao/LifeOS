'use client';
import {useEffect,useRef,useState} from 'react';
import {attachBuiltinUi} from './mount.ts';
import {policy} from './policy.ts';

export function hasBuiltinUi(id:string){return id===policy.id;}

const endpoint='/api/plugins?action=repair-builtin-ui';
export function BuiltinUi({activationRevision}:{activationRevision?:string}){
  const host=useRef<HTMLDivElement>(null);
  const repairRequest=useRef<AbortController|null>(null);
  const [state,setState]=useState<'loading'|'failed'|'available'|'repairing'|'unconfirmed'>('loading');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    if(!host.current)return;
    const probe=new AbortController();
    const detach=attachBuiltinUi(host.current,activationRevision??'',()=>{
      setState('failed');
      // A missing or blocked script is NOT evidence that an installation can be repaired.
      if(!activationRevision)return;
      const params=new URLSearchParams({id:policy.id,activationRevision});
      void fetch(endpoint+'&'+params,{cache:'no-store',mode:'same-origin',redirect:'error',signal:probe.signal})
        .then(res=>res.ok?res.json():null)
        .then(data=>{if(!probe.signal.aborted&&data?.repairable===true)setState('available');})
        .catch(()=>{/* A failed probe must leave only the read-only reload action. */});
    });
    return ()=>{probe.abort();repairRequest.current?.abort();repairRequest.current=null;detach();};
  },[attempt,activationRevision]);

  function reload(){setState('loading');setAttempt(n=>n+1);}
  async function repair(){
    if(!activationRevision||state!=='available'||repairRequest.current)return;
    const controller=new AbortController();
    repairRequest.current=controller;setState('repairing');
    const timer=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch(endpoint,{method:'POST',mode:'same-origin',redirect:'error',cache:'no-store',
        signal:controller.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:policy.id,activationRevision})});
      const result=response.ok?await response.json():null;
      if(repairRequest.current!==controller)return;
      if(typeof result?.repaired==='boolean')reload();
      else setState('unconfirmed');
    }catch{
      if(repairRequest.current===controller)setState('unconfirmed');
    }finally{
      clearTimeout(timer);
      if(repairRequest.current===controller)repairRequest.current=null;
    }
  }
  return <>
    <div ref={host}/>
    {state!=='loading'&&<section className="panel" role="alert">
      {state==='available'||state==='repairing'?<>
        <p>当前安装需要补齐或更新界面文件。补齐后可继续保存转写结果，不会重跑转写或删除历史资料。</p>
        <button className="btn primary" type="button" disabled={state==='repairing'} onClick={repair}>
          {state==='repairing'?'正在补齐界面…':'补齐界面文件'}
        </button>
      </>:<p>{state==='unconfirmed'?'未能确认补齐结果。请重新加载界面检查状态。':'已安装的应用界面未通过验证或暂不可用。'}</p>}
      <button className="btn" type="button" disabled={state==='repairing'} onClick={reload}>重新加载界面</button>
    </section>}
  </>;
}
