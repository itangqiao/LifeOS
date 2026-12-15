export const statusCopy = {
 checking: '正在检查网页收藏入口…',
 denied: '入口未获授权，请检查插件是否启用及工作台访问权限。',
 missing: '尚未配置有效的 LifeOS HTTPS 工作台，请检查工作台地址和证书。',
 mismatch: '当前地址与配置不符，请从原先配置的 HTTPS 工作台进入。',
 unavailable: '暂时无法读取插件状态，请检查工作台连接后重试。',
 offline: '网页收藏服务未响应，请在插件管理中检查服务状态后重试。',
 ready: '网页收藏入口就绪',
};
export type Readiness = keyof typeof statusCopy;

export type WebdeckProbe = (origin: string, signal: AbortSignal) => Promise<Readiness>;

export type WebdeckServiceState='unmanaged'|'configuration-required'|'stopped'|'starting'|'running'|'degraded'|'stopping'|'failed'|'unavailable';
export type WebdeckServiceStatus={state:WebdeckServiceState;stage:string|null;missing:string[];checkedAt:string};
