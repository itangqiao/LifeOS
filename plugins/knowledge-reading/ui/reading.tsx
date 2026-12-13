'use client';
import {useEffect,useRef,useState} from 'react';
import {BookOpen,Plus,ExternalLink} from 'lucide-react';
import {parseVideoSource} from '../source';
import {parseSubtitleFile,type TranscriptSegment} from '../subtitle-import';
import type {ReadingNote} from '../archive';
import styles from './reading.module.css';

type Shelf={revision:string;rows:ReadingNote[]};
type ImportMode='subtitle'|'whisper';
type Lamp='idle'|'active'|'success'|'error'|'blocked';
type TaskState='uploading'|'queued'|'running'|'completed'|'failed'|'cancelled'|'interrupted'|'unconfirmed'|'pending-save';
type TranscriptionTask={id:string;key:string;sourceUrl:string;title:string;createdAt:string;updatedAt:string;fileName:string;state:TaskState;phase:string;progress:number|null;segments?:number;engineVersion?:string;model?:string;error?:string};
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
const empty={sourceUrl:'',title:'',original:''};
const lampLabels:Record<Lamp,string>={idle:'等待 / 跳过',active:'处理中',success:'成功',error:'失败',blocked:'需要授权或配置'};
function CollectionStage({name,state,detail,elapsed,progress}:{name:string;state:Lamp;detail:string;elapsed?:string;progress?:number|null}){
 return <details className={styles.stage} data-state={state} data-testid="collection-stage">
  <summary><span className={styles.lamp} aria-hidden="true"/><strong>{name}</strong><small>{lampLabels[state]}{elapsed?' · '+elapsed:''}</small></summary>
  <p>{detail}</p>{progress!=null&&<progress max={100} value={progress}/>}
 </details>;
}
function elapsed(task:TranscriptionTask){const start=Date.parse(task.createdAt),end=Date.parse(task.updatedAt);
 return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?((end-start)/1000).toFixed(1)+' 秒（最近收据）':undefined;
}
const phaseLabels:Record<string,string>={uploading:'上传到本机',queued:'等待启动',extracting:'正在提取音轨',transcribing:'Whisper 正在转写',saving:'正在保存逐字稿',complete:'已完成',recovered:'中断已清理'};
const stateLabels:Record<TaskState,string>={uploading:'上传中',queued:'排队中',running:'运行中',completed:'已完成',failed:'失败',cancelled:'已取消',interrupted:'中断已清理',unconfirmed:'等待确认','pending-save':'待保存'};
export default function Reading(){
 const modal=useRef<HTMLDialogElement>(null);
 const [shelf,setShelf]=useState<Shelf>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[transcriptionBusy,setTranscriptionBusy]=useState(false);
 const [draft,setDraft]=useState(empty),[selected,select]=useState(''),[original,toggle]=useState(true);
 const [mode,setMode]=useState<ImportMode>('subtitle'),[segments,setSegments]=useState<TranscriptSegment[]>([]),[subtitleFileName,setSubtitleFileName]=useState('');
 const [mediaFile,setMediaFile]=useState<File|null>(null),[task,setTask]=useState<TranscriptionTask|null>(null),[taskLoaded,setTaskLoaded]=useState(false);
 const [message,notify]=useState(''),[readAttempt,retryRead]=useState(0);
 const [pollLock,setPollLock]=useState<{taskId:string;message:string}|null>(null);
 const [startFailure,setStartFailure]=useState('');
 const [checkedKey,setCheckedKey]=useState(''),[linkFailed,setLinkFailed]=useState(false),[subtitleState,setSubtitleState]=useState<Lamp>('idle'),[subtitleDetail,setSubtitleDetail]=useState('等待选择已授权字幕文件');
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
    const data=await res.json();
    if(!active)return;
    if(res.status===409&&data.error==='任务状态正在更新，请稍后重试。'){
     setPollLock({taskId:task.id,message:data.error});
     timer=setTimeout(poll,2000);return;
    }
    setPollLock(null);
    if(!res.ok)throw Error(data.error||'任务状态读取失败');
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
 const taskActive=Boolean(task&&['uploading','queued','running','unconfirmed','pending-save'].includes(task.state));
 function parsedSource(){try{return parseVideoSource(draft.sourceUrl);}catch{return null;}}
 const checked=Boolean(checkedKey&&parsedSource()?.key===checkedKey);
 const matchingTask=task&&task.key===parsedSource()?.key?task:null;
 function source(){const video=parseVideoSource(draft.sourceUrl);if(rows.some(n=>n.key===video.key))throw Error('该视频分集已收录，请直接打开。');if(checkedKey!==video.key)throw Error('请先检查视频链接。');return video.url;}
 function checkLink(){
  try{const video=parseVideoSource(draft.sourceUrl);if(rows.some(n=>n.key===video.key))throw Error('该视频分集已收录，请直接打开。');
   setCheckedKey(video.key);setLinkFailed(false);setDraft(prev=>({...prev,sourceUrl:video.url}));
   notify('链接已校验。远程字幕读取授权尚未确认，请导入授权字幕或本地媒体。');
  }catch(e){setCheckedKey('');setLinkFailed(true);notify(e instanceof Error&&e.message.includes('收录')?e.message:'请检查完整 B 站视频地址。');}
 }
 function openAdd(){
  notify('');
  if(task&&(taskActive||(!draft.sourceUrl&&!['completed','cancelled'].includes(task.state)))){
   setDraft({...empty,sourceUrl:task.sourceUrl,title:task.title});setCheckedKey(task.key);setMode('whisper');
  }
  modal.current?.showModal();
 }
 async function loadSubtitle(event:React.ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  setBusy(true);setSubtitleState('active');setSubtitleDetail('正在读取本机字幕文件');setSegments([]);setSubtitleFileName('');setDraft(prev=>({...prev,original:''}));
  try{
   if(file.size>8*1024*1024)throw new Error('字幕文件超过 8 MiB');
   const parsed=parseSubtitleFile(file.name,await file.text());setSegments(parsed.segments);setSubtitleFileName(file.name);
   setDraft(prev=>({...prev,title:prev.title||file.name.replace(/\.[^.]+$/,''),original:parsed.original}));
   setSubtitleState('success');setSubtitleDetail(`已解析 ${parsed.segments.length} 段，等待确认保存`);
   notify(`已解析 ${parsed.segments.length} 段字幕，请核对视频地址并确认。`);
  }catch(e){const detail=e instanceof Error?e.message:'字幕解析失败，请检查文件格式。';setSubtitleState('error');setSubtitleDetail(detail);notify(detail);}
  finally{setBusy(false);}
 }
 function chooseMedia(event:React.ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0]??null;event.target.value='';
  if(file&&file.size>512*1024*1024){setMediaFile(null);notify('媒体文件超过 512 MiB。');return;}
  setMediaFile(file);notify(file? '已选择本地媒体文件。':'');
 }
 async function save(){
  if(busy||transcriptionBusy||taskActive||!checked||!segments.length)return;
  setBusy(true);
  try{
   const video=source(),payload={sourceKind:'subtitle-file',sourceUrl:video,title:draft.title,segments,fileName:subtitleFileName,confirmed:true,revision:shelf?.revision};
   const next=await request(payload);setShelf(next);select(next.rows[0].key);toggle(true);setDraft(empty);setSegments([]);setSubtitleFileName('');setMediaFile(null);setMode('subtitle');setCheckedKey('');setLinkFailed(false);setSubtitleState('idle');setSubtitleDetail('等待选择已授权字幕文件');modal.current?.close();
  }catch(e){try{setShelf(await request());}catch{}notify(e instanceof Error&&/[一-鿿]/.test(e.message)?e.message:'保存未确认，请检查资料库后重试。草稿已保留。');}
  finally{setBusy(false);}
 }
 async function startTranscription(){
  if(busy||transcriptionBusy||taskActive||!checked)return;
  if(!mediaFile){notify('请先选择本地视频或音频文件。');return;}
  if(!draft.title.trim()){notify('请填写资料标题。');return;}
  setTranscriptionBusy(true);setStartFailure('');setTask(null);
  try{
   const video=source(),metadata=encodeURIComponent(JSON.stringify({sourceUrl:video,title:draft.title,fileName:mediaFile.name}));
   const res=await fetch('/api/knowledge-reading/transcribe',{method:'POST',headers:{
    'X-LifeOS-Reading':'1','X-LifeOS-Reading-Metadata':metadata,'Content-Type':'application/octet-stream'
   },body:mediaFile});
   const data=await res.json();if(!res.ok)throw Error(data.error||'本机转写启动失败');
   setTask(data.task);notify('媒体文件已上传到本机，转写任务已启动。');
  }catch(e){const detail=e instanceof Error?e.message:'本机转写启动失败。';setStartFailure('启动结果未确认：'+detail+'。请核对任务后再试。');notify(detail);
   try{setTask(await latestTask());}catch{}
  }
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
   setTask(data.task);notify(data.task.state==='pending-save'?'转写结果已保留，请仅重试保存。':data.task.state==='completed'?'逐字稿已保存。':'中断任务已清理，可重新提交。');
  }catch(e){notify(e instanceof Error?e.message:'任务恢复失败。');}
 }
 async function retrySave(){
  if(!task||task.state!=='pending-save'||busy||transcriptionBusy)return;
  setBusy(true);
  try{
   const res=await fetch('/api/knowledge-reading/transcribe/'+task.id,{method:'POST',
    headers:{'X-LifeOS-Reading':'1','Content-Type':'application/json'},body:JSON.stringify({retrySave:true})});
   const data=await res.json();if(!res.ok)throw Error(data.error||'重试保存失败');
   const next=data.task as TranscriptionTask;setTask(next);
   if(next.state==='completed'){
    notify('逐字稿已保存。');
    try{const updated=await request();setShelf(updated);select(next.key);toggle(true);}
    catch{notify('逐字稿已保存，资料库刷新失败，请重新加载。');}
   }else notify(next.error||'转写结果仍保留，等待保存。');
  }catch(e){notify(e instanceof Error?e.message:'保存结果未确认，请刷新后核对。');}
  finally{setBusy(false);}
 }
 function field(key:keyof typeof empty,label:string,placeholder='',long=false){
  const props={required:true,disabled:busy||transcriptionBusy||taskActive,value:draft[key],placeholder,onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{
   if(!busy&&!transcriptionBusy&&!taskActive){if(key==='sourceUrl'){setCheckedKey('');setLinkFailed(false);setStartFailure('');}setDraft({...draft,[key]:e.target.value});notify('');}
  }};
  return <label>{label}{long?<textarea {...props} rows={6}/>:<input {...props} type={key==='title'?'text':'url'}/>}</label>;
 }
 const hasSummary=Boolean(current?.summary);
 return <section className={'panel '+styles.reader} aria-label="知识精读">
  <header><h2>资料库 <small>{rows.length} 篇</small></h2><button className="btn primary" disabled={!shelf||!taskLoaded} onClick={openAdd}><Plus size={16}/>添加链接</button></header>
  {error?<div><p role="alert">资料库读取失败：{error}</p>
   <button className="btn" type="button" onClick={()=>{setError('');retryRead(n=>n+1);}}>重试读取资料库</button>
  </div>:!shelf?<p role="status">正在读取资料…</p>:!current?
   <div className={styles.empty}><BookOpen size={36}/><h2>添加第一篇视频资料</h2><p>粘贴 B 站视频链接，导入授权字幕或转写本地音视频。</p></div>:
   <div className={styles.grid}>
    <nav aria-label="资料列表">{rows.map(row=><button key={row.key} aria-pressed={row===current} onClick={()=>{select(row.key);toggle(true);}}>
     {row.title}<small>{row.key} · {row.sourceKind==='biji'?'历史笔记':row.sourceKind==='whisper'?'本机转写':'本地字幕'} · {new Date(row.savedAt).toLocaleDateString('zh-CN')}</small></button>)}</nav>
    <article key={current.key}><h2>{current.title}</h2>
     <header><div className="tabs"><button className={original||!hasSummary?'active':''} aria-pressed={original||!hasSummary} onClick={()=>toggle(true)}>逐字稿</button>
      {hasSummary&&<button className={!original?'active':''} aria-pressed={!original} onClick={()=>toggle(false)}>AI 笔记</button>}</div>
      <div><a href={current.sourceUrl} target="_blank" rel="noreferrer">视频 <ExternalLink size={13}/></a>
       </div></header>
     <div data-testid="reading-transcript" className={styles.text} key={String(original)}>{original||!hasSummary?current.original:current.summary}</div>
    </article>
   </div>}
  <dialog ref={modal} aria-label="导入视频笔记" onCancel={e=>{if(busy||transcriptionBusy)e.preventDefault();}}>
   <form onSubmit={e=>{e.preventDefault();if(mode==='whisper')void startTranscription();else void save();}} autoComplete="off">
    <h2>添加视频资料</h2>{field('sourceUrl','B 站视频','https://www.bilibili.com/video/BV…')}
    <button type="button" className="btn" disabled={busy||transcriptionBusy||taskActive} onClick={checkLink}>检查链接</button>
    <section className={styles.pipeline} aria-label="采集引擎状态">
     <CollectionStage name="链接校验" state={checked?'success':linkFailed?'error':'idle'} detail={checked?'已校验完整链接及本机分 P 去重':linkFailed?'链接无效或资料已收录':'等待检查链接'}/>
     <CollectionStage name="B 站已有字幕" state={checked?'blocked':'idle'} detail={checked?'尚未确认正式字幕读取接口授权；未执行远端探测。可导入授权字幕文件。':'等待链接校验'}/>
     <CollectionStage name="免费在线转写（Groq）" state={checked?'blocked':'idle'} detail={checked?'待确认免费账户和媒体外发授权，当前未调用云端接口。':'等待前序检查'}/>
     <CollectionStage name="本地字幕文件" state={subtitleState} detail={subtitleDetail}/>
     <CollectionStage name="本机 Whisper" state={transcriptionBusy?'active':!matchingTask?(startFailure?'blocked':'idle'):matchingTask.state==='running'||matchingTask.state==='uploading'?'active':matchingTask.state==='completed'?'success':matchingTask.state==='failed'?'error':['unconfirmed','pending-save'].includes(matchingTask.state)?'blocked':'idle'}
      detail={transcriptionBusy?'正在上传至本机':matchingTask?(matchingTask.error??(phaseLabels[matchingTask.phase]??matchingTask.phase)+' · '+stateLabels[matchingTask.state]):startFailure||'等待用户选择授权媒体并启动'}
      elapsed={matchingTask?elapsed(matchingTask):undefined} progress={matchingTask?.state==='running'?matchingTask.progress:undefined}/>
    </section>
    <div className={styles.modeTabs}>
     <button type="button" disabled={busy||transcriptionBusy||taskActive} aria-pressed={mode==='subtitle'} onClick={()=>setMode('subtitle')}>字幕文件</button>
     <button type="button" disabled={busy||transcriptionBusy||taskActive} aria-pressed={mode==='whisper'} onClick={()=>setMode('whisper')}>本机转写</button>
    </div>
    {mode==='subtitle'?<>
     <label>字幕文件（SRT / WebVTT / BCC JSON）<input type="file" accept=".srt,.vtt,.json" disabled={busy||transcriptionBusy||taskActive} onChange={loadSubtitle}/></label>
     {subtitleFileName&&<p>已解析：{subtitleFileName} · {segments.length} 段</p>}
     {field('title','资料标题','视频标题')}
     <label>字幕预览<textarea rows={8} readOnly value={draft.original} placeholder="选择字幕文件后显示带时间戳的逐字稿。"/></label>
     <p>文件在本机浏览器解析，确认后保存到知识精读私有档案。</p>
     <button type="button" className="btn" disabled={busy||transcriptionBusy||taskActive} onClick={()=>{setSegments([]);setSubtitleFileName('');setDraft(prev=>({...prev,original:''}));setSubtitleState('idle');setSubtitleDetail('等待选择已授权字幕文件');notify('已清空字幕草稿。');}}>清空字幕草稿</button>
    </>:<>
     <label>本地视频 / 音频文件
      <input type="file" accept=".mp4,.mov,.m4v,.mkv,.webm,.avi,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac" disabled={busy||transcriptionBusy||taskActive} onChange={chooseMedia}/>
     </label>
     {mediaFile&&<p>已选择：{mediaFile.name} · {(mediaFile.size/1024/1024).toFixed(1)} MiB</p>}
     {field('title','资料标题','视频标题')}
     <p>只处理你有权使用的本地文件。媒体仅传入本机 LifeOS，使用本机 FFmpeg 与 whisper.cpp；不下载 B 站视频、不上传第三方、不调用 GPT。单文件上限 512 MiB，音频超过 3 小时将拒绝转写，请先分段。</p>
     <button type="button" className="btn primary" disabled={busy||transcriptionBusy||taskActive||!checked||!mediaFile} onClick={()=>void startTranscription()}>
      {transcriptionBusy?'正在上传到本机…':'开始本机转写'}
     </button>
     {matchingTask&&task&&<section className={styles.task} aria-label="本机转写任务">
      <header><strong>转写任务</strong><small>{stateLabels[task.state]}</small></header>
      <p>{task.phase==='complete'?stateLabels[task.state]:(phaseLabels[task.phase]??task.phase)} · {task.fileName}</p>
      {task.progress!==null&&<progress max={100} value={task.progress}/>}
      {task.segments!==undefined&&<p>已保存 {task.segments} 段逐字稿 · {task.model??''} · whisper.cpp {task.engineVersion??''}</p>}
      {task.error&&<p role="alert">{task.error}</p>}
      {pollLock?.taskId===task.id&&['queued','running'].includes(task.state)&&<p role="status">{pollLock.message}</p>}
      {task.state==='pending-save'&&<><p>识别结果已保留。重试只写入资料库，不会重新运行 Whisper。</p>
       <button type="button" className="btn primary" disabled={busy||transcriptionBusy} onClick={()=>void retrySave()}>{busy?'保存中…':'仅重试保存'}</button></>}
      {task.state==='running'&&<button type="button" className="btn" onClick={()=>void cancelTranscription()}>取消转写</button>}
      {task.state==='unconfirmed'&&<><p>上次服务中断，进程状态未知。请先在 macOS 活动监视器确认 ffmpeg 和 whisper-cli 已退出。</p>
       <button type="button" className="btn" onClick={()=>void recoverTranscription()}>确认进程已停止并恢复</button></>}
      {task.state==='interrupted'&&<p>残留文件已清理，任务记录已保留。可以重新发起转写。</p>}
     </section>}
    </>}
    <div role="status">{message}</div>
    <header><small>仅保存在本机插件目录</small><div><button type="button" className="btn" disabled={busy||transcriptionBusy} onClick={()=>modal.current?.close()}>取消</button>　
     <button className="btn primary" disabled={busy||transcriptionBusy||taskActive||!checked||!segments.length||mode==='whisper'}>{busy?'保存中…':'确认导入'}</button></div></header>
   </form>
  </dialog>
 </section>;
}
