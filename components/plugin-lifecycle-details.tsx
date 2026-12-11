'use client';
import type {LifecycleRow} from '@/src/modules/plugin-lifecycle';
import type {ServiceHealth} from '@/src/supervisor/service-health';
import type {WebdeckServiceStatus} from '@/src/supervisor/webdeck-control';
export type BuiltinObservation={token:string;entries:{id:string;mode:string;installedVersion:string|null;availableVersion?:string;canUpgrade?:boolean;canRollback?:boolean}[]};
export const lifecycleLabels={unknown:'待核实',missing:'未安装',enabled:'已启用',disabled:'已停用',blocked:'依赖阻断',eligible:'具备激活资格',draining:'停用中'};
const serviceLabels={unmanaged:'待配置托管', 'configuration-required':'环境配置缺失',stopped:'已停止',starting:'启动中',running:'运行中',degraded:'健康异常',stopping:'停止中',failed:'失败',unavailable:'不可用'};
export function PluginLifecycleDetails({row,builtin,health,webdeck,stale}:{row:LifecycleRow;builtin:BuiltinObservation|null;health:ServiceHealth|null;webdeck:WebdeckServiceStatus|null;stale:boolean}){
 const candidate=builtin?.entries.find(e=>e.id===row.id);
 const isDeck=row.id==='webdeck.bookmarks';
 return <section aria-label="生命周期详情">
 <h3>生命周期</h3>
 <dl><dt>安装状态</dt><dd>{stale?'待重新核实':lifecycleLabels[row.activation]}</dd>
 <dt>安装方式</dt><dd>{candidate?.mode==='trusted-local-package'?'可信内置注册包':candidate?.mode==='operator-generated'?'操作者生成安装包':row.source==='managed'?'受控工具注册':'本地安装包 / 待核实'}</dd>
 <dt>安装版本 / 可用版本</dt><dd>{stale?'待重新核实':row.version??'未确认'} / {candidate?.availableVersion??'未提供'}</dd>
 <dt>更新与回滚</dt><dd>{candidate?.canUpgrade?'注册包可更新':candidate?.canRollback?'注册包可回滚':'未提供可执行更新'}{isDeck?'（服务内容及数据库升级需单独验收）':''}</dd>
 <dt>导航注册</dt><dd>{stale?'待重新核实':row.navigation==='registered'?'已注册':row.navigation==='hidden'?'已隐藏':row.navigation==='none'?'无应用导航':'待核实'}</dd>
 <dt>运行环境</dt><dd>{isDeck?(webdeck?serviceLabels[webdeck.state]:'未取得健康状态'):row.source==='managed'?'运行与审批见动态工具 / 运行记录':health?.state==='ready'?'共享页面服务就绪':health?'共享页面服务异常':'未取得共享服务状态'}</dd>
 {isDeck&&<><dt>数据库</dt><dd>{webdeck?.state==='running'?'服务健康检查通过（包含数据库运行检查）':'初始化与运行角色尚需独立预检；停止或配置缺失无法证明数据库状态'}</dd>
 <dt>缺少配置 / 阶段</dt><dd>{webdeck?.missing.join('、')||webdeck?.stage||'无已报告缺项'}（仅当前服务观测）</dd></>}
 </dl>
 </section>;
}
