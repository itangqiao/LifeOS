// Runs in Chromium's isolated world after a user click. No cookies, network or storage.
function captureNote(){
  if(location.origin!=='https://www.biji.com'||!/^\/mine\/notes\/[\w-]+\/?$/.test(location.pathname))return;
  const editors=[...document.querySelectorAll('.content-editor-content')];
  if(editors.length!==2)return;
  const original=editors.find(e=>e.offsetWidth>0)?.innerText;
  const summary=editors.find(e=>e.offsetWidth===0)?.innerText;
  const title=document.querySelector('.note-item-ai-link[role="link"]')?.innerText?.trim();
  if(!title||!original||!summary||!/^\s*\[\d+:\d{2} - \d+:\d{2}\]/m.test(original)||
     !summary.includes('智能总结')||summary===original)return;
  return {title,noteUrl:location.origin+location.pathname,original,summary};
}
// Executed in the local tab's isolated world. Never call a write API.
function deliverCapture({destination,raw}){
  if(location.href!==destination)return false;
  const target=document.querySelector('dialog[open][data-lifeos-reading-import="v1"]');
  if(!target)return false;
  return !target.dispatchEvent(new CustomEvent('lifeos-reading-capture-v1',{detail:raw,cancelable:true}));
}
const button=document.querySelector('#capture');
button.onclick=async()=>{
  const status=document.querySelector('[role=status]');
  const port=document.querySelector('#port').value;
  if(!/^[1-9]\d{0,4}$/.test(port)||Number(port)>65535){status.textContent='请输入有效本机端口。';return;}
  const destination='http://127.0.0.1:'+port+'/apps/knowledge.reading';
  button.disabled=true;
  try{
    if(!await chrome.permissions.request({origins:['http://127.0.0.1/*']})){
      status.textContent='未授权本机页面。可以重试，或在 LifeOS 手动导入。';return;
    }
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||new URL(tab.url).origin!=='https://www.biji.com'){
      status.textContent='请打开已登录的得到大脑笔记详情。';return;
    }
    status.textContent='正在读取当前笔记…';
    const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:captureNote});
    if(!frame?.result){status.textContent='未识别完整正文；检查登录、笔记详情及两个 Tab 后重试。';return;}
    const raw=JSON.stringify(frame.result);
    if(new TextEncoder().encode(raw).length>12*1024*1024){
      status.textContent='笔记超过导入容量限制。';return;
    }
    const targets=(await chrome.tabs.query({url:destination})).filter(t=>t.url===destination);
    if(targets.length!==1||!targets[0].id){status.textContent='请仅保留一个对应端口的知识精读页面，并打开添加链接。';return;}
    status.textContent='正在发送导入预览…';
    const [receipt]=await chrome.scripting.executeScript({target:{tabId:targets[0].id},func:deliverCapture,args:[{destination,raw}]});
    if(receipt?.result!==true){status.textContent='LifeOS 未接收：请检查导入弹窗、已有草稿或插件状态，再重试当前笔记。';return;}
    status.textContent='已送达预览，尚未保存。请核对来源并确认。';
    await chrome.tabs.update(targets[0].id,{active:true});
    await chrome.windows.update(targets[0].windowId,{focused:true});
  }catch{
    status.textContent='采集或传输失败。请检查 LifeOS 页面中的预览，再按需重试；不会重新生成笔记。';
  }finally{button.disabled=false;}
};
