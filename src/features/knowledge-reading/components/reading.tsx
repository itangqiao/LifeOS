'use client';
import {useEffect,useRef,useState} from 'react';
import {BookOpen,Plus,ExternalLink} from 'lucide-react';
import {parseVideoSource} from '@/plugins/knowledge-reading/source';
import {parseSubtitleFile,type TranscriptSegment} from '@/plugins/knowledge-reading/subtitles';
import type {ReadingNote} from '@/plugins/knowledge-reading/archive';
import styles from './reading.module.css';

type Shelf={revision:string;rows:ReadingNote[]};
type ImportMode='biji'|'subtitle'|'whisper';
type TaskState='uploading'|'queued'|'running'|'completed'|'failed'|'cancelled'|'interrupted'|'unconfirmed';
type TranscriptionTask={id:string;key:string;fileName:string;state:TaskState;phase:string;progress:number|null;segments?:number;engineVersion?:string;model?:string;error?:string};
async function readJson(url:string,init:RequestInit){
 for(let attempt=0;attempt<5;attempt++){
  const res=await fetch(url,init);
  // Only called for reads; a temporary catalog lock or unavailable archive can clear.
  if((res.status===409||res.status===503)&&attempt<4){
   await res.body?.cancel();
   await new Promise(resolve=>setTimeout(resolve,60*(attempt+1)));continue;
  }
  if(!res.ok){
   const data=await res.json().catch(()=>null);
   throw Error(data?.error||'读取失败，请重试。');
  }
  return res.json();
 }
 throw Error('资料库正在处理其他操作，请稍后重试。');
}
async function request(body?:object):Promise<Shelf>{
 const init:RequestInit={cache:'no-store',method:body?'POST':'GET',
  headers:{'X-LifeOS-Reading':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined};
 if(!body)return readJson('/api/knowledge-reading',init);
 const res=await fetch('/api/knowledge-reading',init),data=await res.json();
 if(!res.ok)throw Error(data.error||'保存失败');return data;
}
async function latestTask():Promise<TranscriptionTask|null>{
 const data=await readJson('/api/knowledge-reading/transcribe',{cache:'no-store',headers:{'X-LifeOS-Reading':'1'}});
 return data.task??null;
}
type CapturedNote={title:string;original:string;summary:string;noteUrl:string};
function decodeCapture(raw:string):CapturedNote{
 if(new TextEncoder().encode(raw).length>12*1024*1024)throw Error();
 const {noteUrl,title,original,summary}=JSON.parse(raw);
 if(![noteUrl,title,original,summary].every(t=>typeof t==='string'&&t.trim())||title.length>240||original.length>2000000||summary.length>2000000||original.trim()===summary.trim())throw Error();
 const url=new URL(noteUrl);
 if(url.origin!=='https://www.biji.com'||url.username||url.password||!/^\/mine\/notes\/[a-zA-Z0-9_-]{1,256}\/?$/.test(url.pathname))throw Error();
 return {noteUrl,title,original,summary};
}
const empty={sourceUrl:'',observedUrl:'',noteUrl:'',title:'',original:'',summary:''};
const phaseLabels:Record<string,string>={uploading:'上传到本机',queued:'等待启动',extracting:'正在提取音轨',transcribing:'Whisper 正在转写',saving:'正在保存逐字稿',complete:'已完成',recovered:'已恢复'};
const stateLabels:Record<TaskState,string>={uploading:'上传中',queued:'排队中',running:'运行中',completed:'已完成',failed:'失败',cancelled:'已取消',interrupted:'已恢复',unconfirmed:'等待确认'};
export default function Reading(){
 const modal=useRef<HTMLDialogElement>(null);
 const [shelf,setShelf]=useState<Shelf>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[transcriptionBusy,setTranscriptionBusy]=useState(false);
 const [draft,setDraft]=useState(empty),[selected,select]=useState(''),[original,toggle]=useState(true);
 const [mode,setMode]=useState<ImportMode>('biji'),[segments,setSegments]=useState<TranscriptSegment[]>([]),[subtitleFileName,setSubtitleFileName]=useState('');
 const [mediaFile,setMediaFile]=useState<File|null>(null),[task,setTask]=useState<TranscriptionTask|null>(null),[taskLoaded,setTaskLoaded]=useState(false);
 const [message,notify]=useState(''),[readAttempt,retryRead]=useState(0);
 useEffect(()=>{
  let active=true;
  // Both endpoints acquire the fail-fast catalog lock. Read them sequentially.
  void (async()=>{
   try{const s=await request();if(active)setShelf(s);}
   catch(e){if(active)setError(e instanceof Error?e.message:'资料库读取失败');return;}
   if(!active)return;
   try{const t=await latestTask();if(active)setTask(t);}
   catch(e){if(active)notify(e instanceof Error?e.message:'任务状态读取失败');}
   finally{if(active)setTaskLoaded(true);}
  })();
  return ()=>{active=false;};
 },[readAttempt]);
 useEffect(()=>{
  if(!task?.id||!['queued','running'].includes(task.state))return;
  let active=true,timer:ReturnType<typeof setTimeout>|undefined;
  const poll=async()=>{
   try{
    const res=await fetch('/api/knowledge-reading/transcribe/'+task.id,{cache:'no-store',headers:{'X-LifeOS-Reading':'1'}});
    const data=await res.json();if(!res.ok)throw Error(data.error||'任务状态读取失败');
    if(!active)return;
    const next=data.task as TranscriptionTask;
    if(next.state==='completed'){
     try{
      const updated=await request();
      if(active){setTask(next);setShelf(updated);select(next.key);toggle(true);notify('本机转写完成，逐字稿已保存。');}
     }catch(e){if(active){setTask(next);notify(e instanceof Error?'转写已完成，资料库刷新失败：'+e.message:'转写已完成，资料库刷新失败。');}}
    }else{
     setTask(next);
     if(['queued','running'].includes(next.state))timer=setTimeout(poll,1000);
    }
   }catch(e){if(active){notify(e instanceof Error?e.message:'任务状态读取失败');timer=setTimeout(poll,2000);}}
  };
  void poll();
  return ()=>{active=false;if(timer)clearTimeout(timer);};
 },[task?.id,task?.state]);
 const rows=shelf?.rows??[],current=rows.find(n=>n.key===selected)??rows[0];
 const taskActive=Boolean(task&&['uploading','queued','running'].includes(task.state));
 function source(){const video=parseVideoSource(draft.sourceUrl);if(rows.some(n=>n.key===video.key))throw Error('该视频分集已收录，请直接打开。');return video.url;}
 async function prepare(){try{const url=source();await navigator.clipboard.writeText(url);notify('链接已复制。在得到大脑选择「添加链接」，已有笔记请直接打开。');}catch(e){notify(e instanceof Error&&e.message.includes('收录')?e.message:'请检查 B 站完整视频地址和剪贴板权限。');}}
 async function loadSubtitle(event:React.ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  try{
   if(file.size>8*1024*1024)throw new Error('字幕文件超过 8 MiB');
   const parsed=parseSubtitleFile(file.name,await file.text());setSegments(parsed.segments);setSubtitleFileName(file.name);
   setDraft(prev=>({...prev,title:prev.title||file.name.replace(/\.[^.]+$/,''),original:parsed.original,summary:'',noteUrl:'',observedUrl:''}));
   notify(`已解析 ${parsed.segments.length} 段字幕，请填写视频地址并确认。`);
  }catch(e){notify(e instanceof Error?e.message:'字幕解析失败，请检查文件格式。');}
 }
 function chooseMedia(event:React.ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0]??null;event.target.value='';
  if(file&&file.size>512*1024*1024){setMediaFile(null);notify('媒体文件超过 512 MiB。');return;}
  setMediaFile(file);setTask(null);notify(file? '已选择本地媒体文件。':'');
 }
 const received=useRef(false);
 function applyCapture(raw:string){
  if(mode!=='biji'||busy||transcriptionBusy||!shelf||!modal.current?.open||received.current||[draft.noteUrl,draft.title,draft.original,draft.summary].some(Boolean)){
   notify('已有编辑内容或保存正在进行，请先核对。');return false;
  }
  try{source();const note=decodeCapture(raw);received.current=true;setDraft(prev=>({...prev,...note}));notify('已接收两份正文，待核对来源并确认导入。');return true;}
  catch{notify('请先填写有效且未收录的视频链接，再重新采集完整笔记。');return false;}
 }
 useEffect(()=>{
  const target=modal.current;if(!target)return;
  const receive=(event:Event)=>{if(event instanceof CustomEvent&&typeof event.detail==='string'&&applyCapture(event.detail))event.preventDefault();};
  target.addEventListener('lifeos-reading-capture-v1',receive);return ()=>target.removeEventListener('lifeos-reading-capture-v1',receive);
 });
 function pasteCapture(event:React.ClipboardEvent<HTMLInputElement>){event.preventDefault();applyCapture(event.clipboardData.getData('text/plain'));}
 async function save(){
  setBusy(true);
  try{
   const video=source(),payload=mode==='subtitle'
    ?{sourceKind:'subtitle-file',sourceUrl:video,title:draft.title,segments,fileName:subtitleFileName,confirmed:true,revision:shelf?.revision}
    :{...draft,sourceKind:'biji',sourceUrl:video,confirmed:true,revision:shelf?.revision};
   const next=await request(payload);setShelf(next);select(next.rows[0].key);toggle(true);received.current=false;setDraft(empty);setSegments([]);setSubtitleFileName('');setMediaFile(null);setMode('biji');modal.current?.close();
  }catch(e){try{setShelf(await request());}catch{}notify(e instanceof Error&&/[一-鿿]/.test(e.message)?e.message:'保存未确认，请检查资料库后重试。草稿已保留。');}
  finally{setBusy(false);}
 }
 async function startTranscription(){
  if(!mediaFile){notify('请先选择本地视频或音频文件。');return;}
  if(!draft.title.trim()){notify('请填写资料标题。');return;}
  setTranscriptionBusy(true);setTask(null);
  try{
   const video=source(),metadata=encodeURIComponent(JSON.stringify({sourceUrl:video,title:draft.title,fileName:mediaFile.name}));
   const res=await fetch('/api/knowledge-reading/transcribe',{method:'POST',headers:{
    'X-LifeOS-Reading':'1','X-LifeOS-Reading-Metadata':metadata,'Content-Type':'application/octet-stream'
   },body:mediaFile});
   const data=await res.json();if(!res.ok)throw Error(data.error||'本机转写启动失败');
   setTask(data.task);notify('媒体文件已上传到本机，转写任务已启动。');
  }catch(e){notify(e instanceof Error?e.message:'本机转写启动失败。');}
  finally{setTranscriptionBusy(false);}
 }
 async function cancelTranscription(){
  if(!task)return;
  try{
   const res=await fetch('/api/knowledge-reading/transcribe/'+task.id,{method:'DELETE',headers:{'X-LifeOS-Reading':'1'}});
   const data=await res.json();if(!res.ok)throw Error(data.error||'取消失败');
   if(data.task)setTask(data.task);notify('已发送取消请求，等待本机进程退出。');
  }catch(e){notify(e instanceof Error?e.message:'取消请求失败。');}
 }
 async function recoverTranscription(){
  if(!task||!window.confirm('请先在 macOS 活动监视器确认 ffmpeg 和 whisper-cli 已退出。确认后 LifeOS 会清理残留媒体并保留任务记录。'))return;
  try{
   const res=await fetch('/api/knowledge-reading/transcribe/'+task.id,{method:'POST',
    headers:{'X-LifeOS-Reading':'1','Content-Type':'application/json'},body:JSON.stringify({confirmedStopped:true})});
   const data=await res.json();if(!res.ok)throw Error(data.error||'恢复失败');
   setTask(data.task);notify('中断任务已恢复，残留媒体文件已清理。');
  }catch(e){notify(e instanceof Error?e.message:'任务恢复失败。');}
 }
 function field(key:keyof typeof empty,label:string,placeholder='',long=false){
  const props={required:true,disabled:busy||transcriptionBusy,value:draft[key],placeholder,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{
   if(!busy&&!transcriptionBusy){received.current=false;setDraft({...draft,[key]:e.target.value});notify('');}
  }};
  return <label>{label}{long?<textarea {...props} rows={6}/>:<input {...props} type={key==='title'?'text':'url'}/>}</label>;
 }
 const hasSummary=Boolean(current?.summary);
 return <section className={'panel '+styles.reader} aria-label="知识精读">
  <header><h2>资料库 <small>{rows.length} 篇</small></h2><button className="btn primary" disabled={!shelf||!taskLoaded} onClick={()=>{notify('');setMode('biji');modal.current?.showModal();}}><Plus size={16}/>添加链接</button></header>
  {error?<div><p role="alert">资料库读取失败：{error}</p>
   <button className="btn" type="button" onClick={()=>{setError('');retryRead(n=>n+1);}}>重试读取资料库</button>
  </div>:!shelf?<p role="status">正在读取资料…</p>:!current?
   <div className={styles.empty}><BookOpen size={36}/><h2>添加第一篇视频资料</h2><p>导入 B 站逐字稿、字幕文件与得到大脑笔记。</p></div>:
   <div className={styles.grid}>
    <nav aria-label="资料列表">{rows.map(row=><button key={row.key} aria-pressed={row===current} onClick={()=>{select(row.key);toggle(true);}}>
     {row.title}<small>{row.key} · {row.sourceKind==='biji'?'得到大脑':row.sourceKind==='whisper'?'本机转写':'本地字幕'} · {new Date(row.savedAt).toLocaleDateString('zh-CN')}</small></button>)}</nav>
    <article key={current.key}><h2>{current.title}</h2>
     <header><div className="tabs"><button className={original||!hasSummary?'active':''} aria-pressed={original||!hasSummary} onClick={()=>toggle(true)}>逐字稿</button>
      {hasSummary&&<button className={!original?'active':''} aria-pressed={!original} onClick={()=>toggle(false)}>AI 笔记</button>}</div>
      <div><a href={current.sourceUrl} target="_blank" rel="noreferrer">视频 <ExternalLink size={13}/></a>
       {current.providerNoteId&&<>　<a href={'https://www.biji.com/mine/notes/'+current.providerNoteId} target="_blank" rel="noreferrer">得到大脑 ↗</a></>}</div></header>
     <div data-testid="reading-transcript" className={styles.text} key={String(original)}>{original||!hasSummary?current.original:current.summary}</div>
    </article>
   </div>}
  <dialog ref={modal} data-lifeos-reading-import="v1" aria-label="导入视频笔记" onCancel={e=>{if(busy||transcriptionBusy)e.preventDefault();}}>
   <form onSubmit={e=>{e.preventDefault();if(mode==='whisper')void startTranscription();else void save();}} autoComplete="off">
    <h2>添加视频资料</h2>{field('sourceUrl','B 站视频','https://www.bilibili.com/video/BV…')}
    <div className={styles.modeTabs}>
     <button type="button" disabled={busy||transcriptionBusy||taskActive} aria-pressed={mode==='biji'} onClick={()=>setMode('biji')}>得到大脑</button>
     <button type="button" disabled={busy||transcriptionBusy||taskActive} aria-pressed={mode==='subtitle'} onClick={()=>setMode('subtitle')}>字幕文件</button>
     <button type="button" disabled={busy||transcriptionBusy||taskActive} aria-pressed={mode==='whisper'} onClick={()=>setMode('whisper')}>本机转写</button>
    </div>
    {mode==='biji'?<>
     <div><button className="btn" type="button" disabled={busy||transcriptionBusy} onClick={prepare}>复制规范链接</button>　<a href="https://www.biji.com/note" target="_blank" rel="noreferrer">打开得到大脑 ↗</a></div>
     <p>打开已有笔记，或在得到大脑手动生成一次。在浏览器助手点击「提取并发送至 LifeOS」。</p>
     <p aria-label="导入进度">{busy?'3/3 正在保存':draft.original&&draft.summary?'2/3 已接收 · 核对来源并确认':'1/3 等待采集 · 保持此弹窗打开'}</p>
     <button type="button" className="btn" disabled={busy||transcriptionBusy} onClick={()=>{received.current=false;setDraft(prev=>({...empty,sourceUrl:prev.sourceUrl}));notify('已清空未保存的采集内容，可重新采集。');}}>清空采集草稿</button>
     <input aria-label="导入采集结果" placeholder="备用 · 手动粘贴采集结果" disabled={busy||transcriptionBusy} onPaste={pasteCapture}/>
     {field('title','资料标题')}{field('noteUrl','得到大脑笔记地址','https://www.biji.com/mine/notes/…')}
     {field('observedUrl','笔记关联的视频地址','从笔记来源打开视频，复制地址进行核对')}
     <div className={styles.pair}>{field('original','逐字稿','保留时间戳',true)}{field('summary','AI 笔记','粘贴笔记正文',true)}</div>
    </>:mode==='subtitle'?<>
     <label>字幕文件（SRT / WebVTT / BCC JSON）<input type="file" accept=".srt,.vtt,.json" disabled={busy||transcriptionBusy} onChange={loadSubtitle}/></label>
     {subtitleFileName&&<p>已解析：{subtitleFileName} · {segments.length} 段</p>}
     {field('title','资料标题','视频标题')}
     <label>字幕预览<textarea rows={8} readOnly value={draft.original} placeholder="选择字幕文件后显示带时间戳的逐字稿。"/></label>
     <p>文件在本机浏览器解析，确认后保存到知识精读私有档案。</p>
     <button type="button" className="btn" disabled={busy||transcriptionBusy} onClick={()=>{setSegments([]);setSubtitleFileName('');setDraft(prev=>({...prev,original:''}));notify('已清空字幕草稿。');}}>清空字幕草稿</button>
    </>:<>
     <label>本地视频 / 音频文件
      <input type="file" accept=".mp4,.mov,.m4v,.mkv,.webm,.avi,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac" disabled={busy||transcriptionBusy||taskActive} onChange={chooseMedia}/>
     </label>
     {mediaFile&&<p>已选择：{mediaFile.name} · {(mediaFile.size/1024/1024).toFixed(1)} MiB</p>}
     {field('title','资料标题','视频标题')}
     <p>只处理你有权使用的本地文件。媒体仅传入本机 LifeOS，使用本机 FFmpeg 与 whisper.cpp；不下载 B 站视频、不上传第三方、不调用 GPT。单文件上限 512 MiB，最长处理前三小时。</p>
     <button type="button" className="btn primary" disabled={busy||transcriptionBusy||taskActive||!mediaFile} onClick={()=>void startTranscription()}>
      {transcriptionBusy?'正在上传到本机…':'开始本机转写'}
     </button>
     {task&&<section className={styles.task} aria-label="本机转写任务">
      <header><strong>转写任务</strong><small>{stateLabels[task.state]}</small></header>
      <p>{phaseLabels[task.phase]??task.phase} · {task.fileName}</p>
      {task.progress!==null&&<progress max={100} value={task.progress}/>}
      {task.segments!==undefined&&<p>已保存 {task.segments} 段逐字稿 · {task.model??''} · whisper.cpp {task.engineVersion??''}</p>}
      {task.error&&<p role="alert">{task.error}</p>}
      {task.state==='running'&&<button type="button" className="btn" onClick={()=>void cancelTranscription()}>取消转写</button>}
      {task.state==='unconfirmed'&&<><p>上次服务中断，进程状态未知。请先在 macOS 活动监视器确认 ffmpeg 和 whisper-cli 已退出。</p>
       <button type="button" className="btn" onClick={()=>void recoverTranscription()}>确认进程已停止并恢复</button></>}
      {task.state==='interrupted'&&<p>残留文件已清理，任务记录已保留。可以重新发起转写。</p>}
     </section>}
    </>}
    <div role="status">{message}</div>
    <header><small>仅保存在本机插件目录</small><div><button type="button" className="btn" disabled={busy||transcriptionBusy} onClick={()=>modal.current?.close()}>取消</button>　
     <button className="btn primary" disabled={busy||transcriptionBusy||mode==='whisper'}>{busy?'保存中…':'确认导入'}</button></div></header>
   </form>
  </dialog>
 </section>;
}
