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

// Public identities only. Recipes and catalog responses cannot register a writer.
export const builtinApps = {
  reading: {id:'knowledge.reading', optionalInCatalog:true},
  webdeck: {id:WEBDECK_ID, optionalInCatalog:false},
} as const;
export function builtinApp(id:string){
  return Object.values(builtinApps).find(app=>app.id===id);
}

/** Curated local setup recipes, never executed by the browser. The installed
 * snapshot remains the sole source of app eligibility. */
export const businessAppRecipes=[
 {id:builtinApps.reading.id,name:'知识精读',description:'B 站授权字幕与本机音视频转写',command:'mkdir -p .lifeos/exports && pnpm plugin:pack plugins/knowledge-reading/host-package .lifeos/exports/reading-$(date +%Y%m%d-%H%M%S).lifeos-plugin',note:'安装后启用。仅在本机保存已确认导入的资料，卸载默认保留。'},
 {id:'ai.intelligence',name:'AI 产品情报',description:'官方公告、日报与历史情报',command:'pnpm ai:intelligence .lifeos/exports/ai-$(date +%Y%m%d-%H%M%S).lifeos-plugin',note:'会采集公开官方来源；报告留在本机。'},
 {id:'network.diagnostics',name:'网络诊断中心',description:'网卡、DNS、连通性与路由报告',command:'node --experimental-strip-types plugins/network-diagnostics/src/cli.ts .lifeos/exports/network-$(date +%Y%m%d-%H%M%S).lifeos-plugin --confirm-network-probe',note:'会读取本机网络并探测固定公开目标；报告含私人网络信息。'},
 {id:'family.graph',name:'亲属关系图谱',description:'亲属关系、称谓与家谱快照',command:'node --experimental-strip-types plugins/family-graph/generate.mjs plugins/family-graph/example.json .lifeos/exports/family-$(date +%Y%m%d-%H%M%S).lifeos-plugin',note:'需本机 Graphviz、中文字体及 relationship.js@1.2.9；示例仅为虚构家谱。'},
 {id:builtinApps.webdeck.id,name:'网页收藏',description:'LifeOS 原生网页收藏桌面，统一宿主 HTTPS 与 PostgreSQL 17',command:'pnpm plugin:pack plugins/webdeck/host-package .lifeos/exports/webdeck.lifeos-plugin',note:'优先通过插件中心内置目录一键安装与更新；手动打包仅用于开发者测试。正式运行由 LifeOS 原生宿主管理，使用 LIFEOS_HTTPS_ORIGIN、LIFEOS_HTTPS_KEY、LIFEOS_HTTPS_CERT 及专用 WEBDECK_DATABASE_URL、WEBDECK_AUTH_DATABASE_URL、WEBDECK_AUTH_SECRET；按 docs/SETUP.md 配置。卸载插件入口默认保留业务数据库。'}
] as const;
export type BusinessAppState='unknown'|'missing'|'disabled'|'blocked'|'ready'|'unsupported';
export function businessAppState(snapshot:ActivationSnapshot|null,id:string):BusinessAppState{
 if(!snapshot)return 'unknown';
 const s=snapshot.statuses.find(s=>s.manifest.id===id);
 if(!s)return 'missing';
 if(s.manifest.kind!=='native'||!s.manifest.entrypoints.ui)return 'unsupported';
 return s.effective?'ready':s.blockedBy.length?'blocked':'disabled';
}
