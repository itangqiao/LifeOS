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
document.querySelector('button').onclick=async()=>{
  const status=document.querySelector('[role=status]');
  const output=document.querySelector('textarea');
  output.hidden=true;
  output.value='';
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(new URL(tab.url).origin!=='https://www.biji.com')throw Error();
    const [frame]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:captureNote});
    if(!frame.result)throw Error();
    output.value=JSON.stringify(frame.result);
    output.hidden=false;
    output.select();
    status.textContent='按 ⌘C 或 Ctrl+C 复制，再粘贴到 LifeOS 的「导入采集结果」。请核对来源后保存。';
  }catch{
    status.textContent='未识别到完整的两份正文。请核对当前页和选中的标签，或使用手动导入。';
  }
};
