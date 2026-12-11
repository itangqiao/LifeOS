import {mkdir,lstat} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
const busy=()=>Error('store locked; inspect previous operation before recovery');
/** Bounded acquisition only. Never run/retry the protected callback and
 * never remove or recover a peer lock. Default callers remain fail-fast.
 * Web reads and writes may wait briefly for a cooperating static reader. */
export async function acquireStaticStoreLock(lock:string,waitMs=0){
 if(!Number.isInteger(waitMs)||waitMs<0||waitMs>1000)throw Error('invalid static store lock wait');
 const deadline=performance.now()+waitMs;
 for(;;){
  try{await mkdir(lock,{mode:0o700});return;}
  catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
  if(waitMs===0||performance.now()>=deadline)throw busy();
  // Never wait on an abnormal file or symlink. A disappeared directory
  // means the competing holder may have released it.
  try{const s=await lstat(lock);if(!s.isDirectory()||s.isSymbolicLink())throw busy();}
  catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
  const left=deadline-performance.now();
  if(left<=0)throw busy();
  await delay(Math.min(20,left));
  if(performance.now()>=deadline)throw busy();
 }
}
