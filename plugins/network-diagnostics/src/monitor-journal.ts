import { createHash } from 'node:crypto';
import type { HistorySnapshot } from './history.ts';
import type { Transition } from './monitor.ts';
export type JournalEvent=Transition&{id:string;profile:string;checkedAt:string;config:string};
/** Deterministic event identifier shared by live output and read-only replay. */
export function journalEvents(snapshot:HistorySnapshot):JournalEvent[]{
 const monitor=snapshot.monitor;if(!monitor)return [];
 return monitor.transitions.map(t=>{
  const id=createHash('sha256').update(JSON.stringify([snapshot.profile,snapshot.checkedAt,monitor.config,t.kind,t.key,t.state,t.baseline,t.observed])).digest('hex');
  return {...t,id,profile:snapshot.profile,checkedAt:snapshot.checkedAt,config:monitor.config};
 });
}
export function replayJournal(snapshots:HistorySnapshot[],profile:string,since?:string):JournalEvent[]{
 if(since!==undefined&&(!Number.isFinite(Date.parse(since))||new Date(since).toISOString()!==since))throw Error('Invalid --since timestamp');
 const events=new Map<string,JournalEvent>();
 for(const s of snapshots.filter(s=>s.profile===profile&&(!since||s.checkedAt>=since)).sort((a,b)=>a.checkedAt.localeCompare(b.checkedAt)))for(const e of journalEvents(s))events.set(e.id,e);
 return [...events.values()];
}
