'use client';
import {businessAppRecipes} from '@/src/modules/plugin-apps';
import type {LifecycleRow} from '@/src/modules/plugin-lifecycle';
import type {ServiceHealth} from '@/src/supervisor/service-health';
import type {WebdeckServiceStatus} from '@/src/supervisor/webdeck-control';
export type BuiltinObservation={token:string;entries:{id:string;mode:string;installedVersion:string|null;availableVersion?:string;canUpgrade?:boolean;canRollback?:boolean}[]};
export const lifecycleLabels={unknown:'待核实',missing:'未安装',enabled:'已启用',disabled:'已停用',blocked:'依赖阻断',eligible:'具备激活资格',draining:'停用中'};
const serviceLabels={unmanaged:'待配置托管', 'configuration-required':'环境配置缺失',stopped:'已停止',starting:'启动中',running:'运行中',degraded:'健康异常',stopping:'停止中',failed:'失败',unavailable:'不可用'};
export function PluginLifecycleDetails({row,builtin,health,webdeck,stale}:{row:LifecycleRow;builtin:BuiltinObservation|null;health:ServiceHealth|null;webdeck:WebdeckServiceStatus|null;stale:boolean}){
 const candidate=builtin?.entries.find(e=>e.id===row.id);
 const isDeck=row.id==='webdeck.bookmarks';
 const recipe=businessAppRecipes.find(r=>r.id===row.id);
 return <section aria-label="生命周期详情">
 <h3>生命周期</h3>
 <dl><dt>安装状态</dt><dd>{stale?'待重新核实':lifecycleLabels[row.activation]}</dd>
 <dt>安装方式</dt><dd>{candidate?.mode==='trusted-local-package'?'可信内置注册包':candidate?.mode==='operator-generated'?'操作者生成安装包':row.source==='managed'?'受控工具注册':'本地安装包 / 待核实'}</dd>
 <dt>安装版本 / 可用版本</dt><dd>{stale?'待重新核实':row.version??'未确认'} / {candidate?.availableVersion??'未提供'}</dd>
 <dt>更新与回滚</dt><dd>{candidate?.canUpgrade?'注册包可更新':candidate?.canRollback?'注册包可回滚':'未提供可执行更新'}{isDeck?'（服务内容及数据库升级需单独验收）':''}</dd>
 <dt>导航注册</dt><dd>{stale?'待重新核实':row.navigation==='registered'?'已注册':row.navigation==='hidden'?'已隐藏':row.navigation==='none'?'无应用导航':'待核实'}</dd>
 <dt>运行环境</dt><dd>{stale?'待重新核实':isDeck?(webdeck?serviceLabels[webdeck.state]:'未取得健康状态'):row.source==='managed'?'运行与审批见动态工具 / 运行记录':row.activation==='missing'?'未安装，尚未验证插件运行环境':health?.state==='ready'?'共享页面服务就绪；插件专属环境待核实':health?'共享页面服务异常':'未取得共享服务状态'}</dd>
 <dt>环境观测时间</dt><dd>{stale?'待重新核实':isDeck?(webdeck?new Date(webdeck.checkedAt).toLocaleString('zh-CN'):'未取得服务观测'):row.source==='managed'?'查看运行记录':health?new Date(health.checkedAt).toLocaleString('zh-CN')+'（共享服务）':'未取得观测'}</dd>
 {isDeck&&<><dt>数据库</dt><dd>{webdeck?.state==='running'?'服务健康检查通过（包含数据库运行检查）':'初始化与运行角色尚需独立预检；停止或配置缺失无法证明数据库状态'}</dd>
 <dt>缺少配置 / 阶段</dt><dd>{webdeck?(webdeck.missing.join('、')||webdeck.stage||'当前观测未报告缺项'):'尚无服务观测'}（仅当前服务观测）</dd></>}
 {!isDeck&&<><dt>数据库初始化</dt><dd>{recipe?'当前插件无需独立 PostgreSQL 初始化；本机文件及业务档案按插件流程管理': '由插件契约与运行环境决定，未取得专属预检'}</dd></>}
 </dl>
 {recipe&&<details><summary>部署检查与数据保护</summary>
 <p>{recipe.note}</p>
 {isDeck?<><p>在原私有配置的本机终端执行只读预检；不启动服务、不初始化、不迁移。先备份现有数据库及配置，并确认可恢复。</p><code>npm run --prefix plugins/webdeck/runtime check:deployment</code><p>证书信任、DNS、浏览器登录和既有数据仍需实机验收。已有数据库禁止执行 initialize-empty。</p></>:<><p>沿用安装与管理中的生成指引和授权入口。共享页面健康只证明宿主可用；插件专属依赖及数据需按指引核查。</p>{row.id==='family.graph'&&<p>静态安装包生成需 Graphviz、中文字体及指定关系库；已安装页面的运行状态与生成工具检查分别记录。</p>}{row.id==='network.diagnostics'&&<p>网络探测仅在显式确认后执行；不从目录自动发起外部探测。</p>}{row.id==='ai.intelligence'&&<p>官方来源访问和刷新结果在情报工作区核查；不从目录自动采集。</p>}</>}
 </details>}
 </section>;
}
