import {emptyDashboard,readDashboard,type DashboardData} from './dashboard.ts';
export const dashboardStorageKey='lifeos.home.dashboard.v1';
export type DashboardUpdate=(data:DashboardData)=>DashboardData|null;
type StorageAccess=Pick<Storage,'getItem'|'setItem'>;
export function readDashboardSnapshot(storage:StorageAccess){
 const raw=storage.getItem(dashboardStorageKey);
 return {raw,data:raw===null?emptyDashboard:readDashboard(JSON.parse(raw))};
}
// The caller must hold the same exclusive origin-wide Web Lock for this key.
export function commitDashboard(storage:StorageAccess,expected:string|null,update:DashboardUpdate){
 const snapshot=readDashboardSnapshot(storage);
 if(snapshot.raw!==expected)return {kind:'conflict' as const,...snapshot};
 const next=update(snapshot.data);
 if(next===null)return {kind:'rejected' as const,...snapshot};
 const data=readDashboard(next),raw=JSON.stringify(data);
 if(raw!==snapshot.raw)storage.setItem(dashboardStorageKey,raw);
 return {kind:'saved' as const,raw,data};
}
