import type { Manifest } from './catalog.ts';
export type Entry = { installed: boolean; desiredEnabled: boolean };
export type State = { revision: number; entries: Record<string, Entry>; retained: string[]; audit: { at: string; action: string; id: string; affected: string[]; data?: 'keep' | 'purge' }[] };
export type Action = 'install' | 'enable' | 'disable' | 'uninstall';
export type Request = { id: string; action: Action; revision: number; data?: 'keep' | 'purge'; confirmed?: boolean };
export class ModuleError extends Error { code: number; constructor(message: string, code: number = 400) { super(message); this.code=code; } }
export function initialState(): State { return {revision:0, entries:{}, retained:[], audit:[]}; }
export function createEngine(manifests: readonly Manifest[]) {
  const byId = new Map(manifests.map(m=>[m.id,m]));
  if(byId.size!==manifests.length) throw new Error('Duplicate module ID');
  const get = (id:string) => { const m=byId.get(id); if(!m) throw new ModuleError('未知模块：'+id,404); return m; };
  const requires=(id:string)=>{const m=get(id); return [...new Set([...(m.parent?[m.parent]:[]),...m.dependencies])];};
  const walk=(id:string, stack=new Set<string>(), result=new Set<string>()):string[]=>{
    if(stack.has(id)) throw new Error('Circular module dependency: '+id);
    if(result.has(id)) return [...result];
    stack.add(id); for(const d of requires(id)) walk(d,stack,result); stack.delete(id); result.add(id); return [...result];
  };
  manifests.forEach(m=>walk(m.id));
  const installed=(s:State,id:string)=>s.entries[id]?.installed===true;
  const effective=(s:State,id:string):boolean=>walk(id).every(x=>installed(s,x)&&s.entries[x].desiredEnabled);
  function descendants(id:string):string[] { get(id); return manifests.filter(m=>{let p=m.parent; while(p){if(p===id)return true;p=get(p).parent;}return false;}).map(m=>m.id); }
  function uninstallPlan(s:State,id:string) {
    get(id); if(!installed(s,id)) throw new ModuleError('模块尚未安装',409);
    const targets=new Set([id,...descendants(id)].filter(x=>installed(s,x)));
    const blockers=manifests.filter(m=>installed(s,m.id)&&!targets.has(m.id)&&walk(m.id).some(x=>targets.has(x))).map(m=>m.id);
    const affected=[...targets].sort((a,b)=>walk(b).length-walk(a).length);
    return {revision:s.revision,affected,blockers,resources:affected.flatMap(x=>get(x).resources),physicalRemoval:false, dataCount:0};
  }
  function apply(s:State,r:Request):State {
    if(!['install','enable','disable','uninstall'].includes(r.action))throw new ModuleError('无效操作');
    get(r.id); if(r.revision!==s.revision)throw new ModuleError('模块状态已变化，请刷新后重新确认',409);
    const n:State=structuredClone(s); let affected:string[]=[r.id];
    if(r.action==='install'){
      if(installed(s,r.id))throw new ModuleError('模块已安装',409);
      affected=walk(r.id).filter(x=>!installed(s,x));
      for(const id of affected)n.entries[id]={installed:true,desiredEnabled:true};
      n.retained=n.retained.filter(x=>!affected.includes(x));
    } else if(r.action==='enable'||r.action==='disable') {
      if(!installed(s,r.id))throw new ModuleError('请先安装模块',409);
      if(r.action==='enable'&&requires(r.id).some(x=>!effective(s,x)))throw new ModuleError('请先启用父模块与依赖',409);
      n.entries[r.id].desiredEnabled=r.action==='enable';
    } else {
      if(r.confirmed!==true||!['keep','purge'].includes(r.data??''))throw new ModuleError('请完成卸载及数据保留二次确认');
      const plan=uninstallPlan(s,r.id); if(plan.blockers.length)throw new ModuleError('仍被依赖：'+plan.blockers.join('、'),409);
      affected=plan.affected;
      for(const id of affected)delete n.entries[id];
      // No business data exists yet; record the retention intention only.
      n.retained=[...new Set([...n.retained.filter(x=>!affected.includes(x)),...(r.data==='keep'?affected:[])])];
    }
    n.revision++;
    n.audit.push({at:new Date().toISOString(),action:r.action,id:r.id,affected,...(r.action==='uninstall'?{data:r.data}:{})});
    return n;
  }
  return {effective,installed,uninstallPlan,apply,descendants,requires};
}
