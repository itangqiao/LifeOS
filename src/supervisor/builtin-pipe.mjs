// Host-only builtin adapter. This is not part of the package upload path.
// Pass the actual catalog object, never a JSON copy, a preview, or an ID.
import {execFile,spawn} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,open,readdir,realpath,mkdir,writeFile,unlink,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {LIMITS,parsePackage} from '../../packages/plugin-sdk/src/package.ts';

export const builtinPipe = Object.freeze({
  id:'knowledge.reading', version:'0.1.0', entry:'worker.mjs',
  protocol:'lifeos.knowledge.reading.transcribe.v1',
  digest:'a2bdc4d7db60fa86e11929daf689827153791ec0500a1a5e03dfaed652cd21ff'
});
const paths=['package.json','server/transcriber.ts','subtitles.ts','worker.mjs'];
const run=promisify(execFile);

async function directory(path) {
  const s=await lstat(path);
  if (!s.isDirectory() || s.uid!==process.getuid() || (s.mode&0o077) || await realpath(path)!==path)
    throw Error('expected canonical private directory');
}

async function readPrivate(path) {
  const file=await open(path,constants.O_NOFOLLOW|constants.O_NONBLOCK|constants.O_RDONLY);
  try {
    const s=await file.stat();
    if (!s.isFile() || s.uid!==process.getuid() || (s.mode&0o077) || s.nlink!==1 ||
        s.size<1 || s.size>LIMITS.fileBytes) throw Error('invalid builtin file');
    const data=await file.readFile();
    if (data.length!==s.size) throw Error('builtin size changed');
    return data;
  } finally { await file.close(); }
}

// root is private host storage, not the upload or per-task directory.
async function admit(record,root) {
  if (record!==builtinPipe) throw Error('host catalog record required');
  const {id,version,entry,protocol,digest}=record;
  await directory(root);
  const dist=join(root,'dist');
  await directory(dist);
  await directory(join(dist,'server'));
  if ((await readdir(dist)).sort().join('/')!=='package.json/release.json/server/subtitles.ts/worker.mjs' ||
      (await readdir(join(dist,'server'))).join('/')!=='transcriber.ts') throw Error('unexpected builtin contents');
  const raw=await readPrivate(join(dist,'release.json'));
  if (createHash('sha256').update(raw).digest('hex')!==digest) throw Error('untrusted release');
  const metadata=JSON.parse(raw);
  if (metadata.id!==id || metadata.version!==version || metadata.entry!==entry ||
      metadata.protocol!==protocol || metadata.files.length!==paths.length) throw Error('unexpected identity');
  const files=await Promise.all(paths.map(async (path,index)=>{
    const info=metadata.files[index];
    if (info.path!==path) throw Error('unexpected builtin path');
    const content=(await readPrivate(join(dist,path))).toString('base64');
    return {path:'dist/'+path,bytes:info.bytes,sha256:info.sha256,content};
  }));
  // SDK validation only. Never install or register this transport descriptor.
  parsePackage({format:1,files,manifest:{apiVersion:1,id,version,name:id,kind:'tool',
    entrypoints:{service:'dist/'+entry},dependencies:[],resources:[],capabilities:[]}});
  return join(dist,entry);
}

export async function probeBuiltin(record,root) {
  const entry=await admit(record,root);
  const {stdout}=await run(process.execPath,['--experimental-strip-types',entry,'--probe'],
    {cwd:root,shell:false,env:{},timeout:10000,maxBuffer:4096});
  const probe=JSON.parse(stdout);
  if (probe.id!==record.id || probe.protocol!==record.protocol || !Number.isSafeInteger(probe.pid) ||
      probe.pid<=0 || probe.pid===process.pid) throw Error('invalid worker response');
  return probe;
}

const snapshots=new WeakMap();
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const exclusive={mode:0o600,flag:'wx',flush:true};
const registration=installation=>JSON.stringify({...builtinPipe,installation});

export async function stageReadingRuntime(root,installation,packagedDist) {
  if (!uuid.test(installation)) throw Error('invalid installation');
  await directory(packagedDist);
  await directory(join(packagedDist,'server'));
  await mkdir(root,{mode:0o700});
  const dist=join(root,'dist');
  await mkdir(dist,{mode:0o700});
  await mkdir(join(dist,'server'),{mode:0o700});
  for (const file of [...paths,'release.json'])
    await writeFile(join(dist,file),await readPrivate(join(packagedDist,file)),exclusive);
  await admit(builtinPipe,root);
  await writeFile(join(root,'registration.json'),registration(installation),exclusive);
}

async function verifyInstallation(root,revision) {
  const [installation,state,...rest]=revision.split(':');
  if (!uuid.test(installation)||!uuid.test(state)||rest.length) throw Error('invalid revision');
  await directory(root);
  if ((await readPrivate(join(root,'registration.json'))).toString()!==registration(installation))
    throw Error('installation changed');
  return admit(builtinPipe,root);
}

export async function openReadingRuntime(root,revision) {
  await verifyInstallation(root,revision);
  const snapshot=Object.freeze({revision});
  snapshots.set(snapshot,{root,revision});
  return snapshot;
}

export class ReadingExitUnconfirmed extends Error {
  code='READING_EXIT_UNCONFIRMED';
  constructor(){super('reading process exit unconfirmed');}
}
const barrier=root=>join(root,'active.json');
export async function assertReadingRuntimeIdle(root) {
  await directory(root);
  try { await lstat(barrier(root)); }
  catch (error) { if (error.code==='ENOENT') return; }
  throw new ReadingExitUnconfirmed();
}

function absent(pid) {
  try { process.kill(pid,0); return false; }
  catch (error) { return error.code==='ESRCH'; }
}
const exited=pid=>Number.isSafeInteger(pid)&&pid>1&&pid<=2147483647&&absent(-pid)&&absent(pid);
async function clearBarrier(root,expected) {
  if ((await readPrivate(barrier(root))).toString()!==expected) throw new ReadingExitUnconfirmed();
  await unlink(barrier(root));
}

// Only call while holding the host catalog lock, after checking current revision.
// Recovery never signals any process. Unknown or incomplete ownership stays blocked.
export async function recoverReadingRuntime(snapshot) {
  const value=snapshots.get(snapshot);
  if (!value) throw new ReadingExitUnconfirmed();
  const {root,revision}=value;
  await verifyInstallation(root,revision);
  try { await assertReadingRuntimeIdle(root); return 'idle'; }
  catch {
    try {
      const raw=(await readPrivate(barrier(root))).toString();
      const {token,pid,pgid,revision:owner}=JSON.parse(raw);
      if (owner!==revision||!uuid.test(token)||pid!==pgid||!exited(pid)) throw new ReadingExitUnconfirmed();
      await clearBarrier(root,raw);
      return 'recovered';
    } catch { throw new ReadingExitUnconfirmed(); }
  }
}

const reasons=Object.freeze({
  timestamp:'Whisper 字幕时间戳超出音频时长，未保存转写结果。',
  duration:'音频超过 3 小时上限，请先分段后重新提交。',
  config:'本机转写尚未配置：请设置 LIFEOS_FFMPEG_BIN、LIFEOS_WHISPER_CLI 和 LIFEOS_WHISPER_MODEL。',
  timeout:'local process timed out',audio:'音轨提取失败',model:'模型加载失败',
  directory:'unsafe transcription directory',failed:'worker failed',cancelled:'local process cancelled'
});
function failure(code) {
  const err=new Error(reasons[code]??reasons.failed);
  err.code=code;
  return err;
}
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===keys.split(',').length&&keys.split(',').every(k=>Object.hasOwn(value,k));
function validResult(result) {
  if (!exact(result,'engine,engineVersion,model,original,segments')||result.engine!=='whisper.cpp'||
      typeof result.engineVersion!=='string'||!/^[^\s\0]{1,80}$/.test(result.engineVersion)||
      typeof result.model!=='string'||!/^[^/\\\0\r\n]{1,255}$/.test(result.model)||
      typeof result.original!=='string'||!result.original.length||Buffer.byteLength(result.original)>8*1024*1024||
      !Array.isArray(result.segments)||!result.segments.length||result.segments.length>50000) return false;
  let chars=0,prior=0;
  for (const row of result.segments) {
    if (!exact(row,'endMs,startMs,text')||!Number.isSafeInteger(row.startMs)||!Number.isSafeInteger(row.endMs)||
        row.startMs<prior||row.endMs<=row.startMs||row.endMs>10800000||typeof row.text!=='string'||
        !row.text.trim()||row.text.length>10000||(chars+=row.text.length)>1800000) return false;
    prior=row.startMs;
  }
  return true;
}

function streamWorker(child,onProgress,signal) {
  return new Promise((resolve,reject)=>{
    let closed=false,settled=false,problem,terminal,pending='',bytes=0,percent=-1,extracting=false;
    let escalation,deadline,check;
    const pid=child.pid;
    // A dedicated POSIX session contains the fixed worker and non-detached tools.
    // Retain their native 20m, 10s and 6h limits plus bounded setup/shutdown slack.
    const timer=setTimeout(()=>stop(failure('timeout')), (20*60+10+6*3600+120)*1000);
    function finish(error) {
      if (settled) return;
      settled=true;
      clearTimeout(timer);clearTimeout(escalation);clearTimeout(deadline);clearTimeout(check);
      signal?.removeEventListener('abort',abort);
      if (error instanceof ReadingExitUnconfirmed) {
        child.stdout.destroy();child.unref();
      }
      if (error) reject(error); else resolve(terminal.result);
    }
    function observe() {
      if (settled) return;
      if (closed && exited(pid)) return finish(problem);
      if (closed && !deadline) deadline=setTimeout(()=>finish(new ReadingExitUnconfirmed()),5000);
      if (closed) check=setTimeout(observe,50);
    }
    function send(sig) {
      if (pid>1 && child.exitCode===null && child.signalCode===null) {
        try { process.kill(-pid,sig); } catch { /* require independent exit proof */ }
      }
    }
    function stop(error) {
      if (problem||settled) return;
      problem=error;
      if (closed) return;
      send('SIGTERM');
      escalation=setTimeout(()=>send('SIGKILL'),3000);
      deadline=setTimeout(()=>finish(new ReadingExitUnconfirmed()),8000);
    }
    function abort(){stop(failure('cancelled'));}
    function accept(row) {
      if (terminal) throw failure('failed');
      if (row.kind==='progress'&&exact(row,'kind,percent,phase')) {
        if (row.phase==='extracting'&&row.percent===null&&!extracting) extracting=true;
        else if (extracting&&row.phase==='transcribing'&&Number.isInteger(row.percent)&&
                 row.percent>=0&&row.percent>percent&&row.percent<=100) percent=row.percent;
        else throw failure('failed');
        onProgress({phase:row.phase,percent:row.percent});
      } else if ((row.kind==='succeeded'&&percent>=0&&exact(row,'kind,result')&&validResult(row.result))||
                 (row.kind==='failed'&&exact(row,'code,kind')&&typeof row.code==='string'&&Object.hasOwn(reasons,row.code))||
                 (row.kind==='cancelled'&&exact(row,'kind'))) terminal=row;
      else throw failure('failed');
    }
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      if (problem) return;
      bytes+=Buffer.byteLength(chunk);
      if (bytes>17*1024*1024) return stop(failure('failed'));
      pending+=chunk;
      let pos;
      try {
        while ((pos=pending.indexOf('\n'))!==-1) {
          const line=pending.slice(0,pos);pending=pending.slice(pos+1);
          accept(JSON.parse(line));
        }
      } catch { stop(failure('failed')); }
    });
    child.stdout.on('error',()=>stop(failure('failed')));
    child.once('error',()=>stop(failure('failed')));
    child.once('close',code=>{
      closed=true;
      if (pending||!terminal||terminal.kind!=='succeeded'||code!==0)
        problem??=failure(terminal?.kind==='failed'?terminal.code:'failed');
      observe();
    });
    signal?.addEventListener('abort',abort,{once:true});
    if (signal?.aborted) abort();
  });
}

export async function runInstalledReading(snapshot,cwd,leaf,onProgress,signal) {
  const value=snapshots.get(snapshot);
  if (!value||process.platform==='win32') throw Error('host-issued snapshot required');
  const {root,revision}=value;
  if (typeof leaf!=='string'||!/^input\.[a-z0-9]+$/.test(leaf)) throw Error('invalid task filename');
  await directory(cwd);
  if (cwd===root||cwd.startsWith(root+'/')||root.startsWith(cwd+'/')) throw Error('separate task directory required');
  const entry=await verifyInstallation(root,revision);
  if (signal?.aborted) throw failure('cancelled');
  const token=randomUUID();
  const initial=JSON.stringify({token,revision});
  try { await writeFile(barrier(root),initial,exclusive); }
  catch { throw new ReadingExitUnconfirmed(); }
  const {LIFEOS_FFMPEG_BIN,LIFEOS_WHISPER_CLI,LIFEOS_WHISPER_MODEL}=process.env;
  const env={LIFEOS_FFMPEG_BIN,LIFEOS_WHISPER_CLI,LIFEOS_WHISPER_MODEL,HOME:cwd,TMPDIR:cwd};
  let marker=initial,confirmed=false;
  try {
    const child=spawn(process.execPath,['--experimental-strip-types',entry,'--transcribe',leaf],
      {cwd,shell:false,env,detached:true,stdio:['ignore','pipe','ignore']});
    if (!child.pid) {
      child.on('error',()=>{});
      throw new ReadingExitUnconfirmed();
    }
    const controller=new AbortController();
    const execution=streamWorker(child,onProgress,signal?AbortSignal.any([signal,controller.signal]):controller.signal);
    execution.catch(()=>{});
    try {
      const next=JSON.stringify({token,revision,pid:child.pid,pgid:child.pid});
      const temp=join(root,token+'.tmp');
      await writeFile(temp,next,exclusive);
      await rename(temp,barrier(root));
      marker=next;
    } catch {
      controller.abort();
      await execution.catch(()=>{});
      throw new ReadingExitUnconfirmed();
    }
    try {
      const result=await execution;
      confirmed=exited(child.pid);
      return result;
    } catch (error) {
      confirmed=!(error instanceof ReadingExitUnconfirmed)&&exited(child.pid);
      throw error;
    }
  } finally {
    if (!confirmed) throw new ReadingExitUnconfirmed();
    try { await clearBarrier(root,marker); }
    catch { throw new ReadingExitUnconfirmed(); }
  }
}
