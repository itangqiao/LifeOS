import type {ActivationSnapshot,PluginStatus} from '../supervisor/filesystem.ts';
import {WEBDECK_ID,webdeckEnabled} from './webdeck-entry.ts';
const validId=/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)*$/;
export function isPluginAppId(id:string){return id.length<=96&&validId.test(id);}
export function pluginAppHref(id:string){if(!isPluginAppId(id))throw Error('invalid plugin app id');return '/apps/'+encodeURIComponent(id);}
export function staticPluginHref(id:string){if(!isPluginAppId(id))throw Error('invalid plugin app id');return 'http://127.0.0.1:3001/view/'+encodeURIComponent(id);}
/** Actual static supervisor state only; a planned/managed entry or desired state cannot grant a page. */
export function enabledPluginApps(snapshot:ActivationSnapshot|null):PluginStatus[]{
 return (snapshot?.statuses??[]).filter(s=>s.effective===true&&s.manifest.kind==='native'&&!!s.manifest.entrypoints.ui&&isPluginAppId(s.manifest.id)&&(s.manifest.id!==WEBDECK_ID||webdeckEnabled(snapshot)));
}

/** Curated local setup recipes, never executed by the browser. The installed
 * snapshot remains the sole source of app eligibility. */
export const businessAppRecipes=[
 {id:'ai.intelligence',name:'AI 产品情报',description:'官方公告、日报与历史情报',command:'pnpm ai:intelligence .lifeos/exports/ai-$(date +%Y%m%d-%H%M%S).lifeos-plugin',note:'会采集公开官方来源；报告留在本机。'},
 {id:'network.diagnostics',name:'网络诊断中心',description:'网卡、DNS、连通性与路由报告',command:'node --experimental-strip-types plugins/network-diagnostics/src/cli.ts .lifeos/exports/network-$(date +%Y%m%d-%H%M%S).lifeos-plugin --confirm-network-probe',note:'会读取本机网络并探测固定公开目标；报告含私人网络信息。'},
 {id:'family.graph',name:'亲属关系图谱',description:'亲属关系、称谓与家谱快照',command:'node --experimental-strip-types plugins/family-graph/generate.mjs plugins/family-graph/example.json .lifeos/exports/family-$(date +%Y%m%d-%H%M%S).lifeos-plugin',note:'需本机 Graphviz、中文字体及 relationship.js@1.2.9；示例仅为虚构家谱。'},
 {id:'webdeck.bookmarks',name:'网页收藏',description:'独立 HTTPS 收藏桌面、跨设备共享',command:'pnpm plugin:pack plugins/webdeck/host-package .lifeos/exports/webdeck.lifeos-plugin',note:'安装包仅注册宿主入口。按 WebDeck 文档单独部署 HTTPS 与 PostgreSQL，设置 LIFEOS_WEBDECK_ORIGIN；卸载入口保留业务数据库。'}
] as const;
export type BusinessAppState='unknown'|'missing'|'disabled'|'blocked'|'ready'|'unsupported';
export function businessAppState(snapshot:ActivationSnapshot|null,id:string):BusinessAppState{
 if(!snapshot)return 'unknown';
 const s=snapshot.statuses.find(s=>s.manifest.id===id);
 if(!s)return 'missing';
 if(s.manifest.kind!=='native'||!s.manifest.entrypoints.ui)return 'unsupported';
 return s.effective?'ready':s.blockedBy.length?'blocked':'disabled';
}
