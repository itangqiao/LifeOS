export type Manifest = Readonly<{
  id: string; name: string; description: string; parent?: string;
  dependencies: readonly string[]; category: '情报' | '工具' | '资产'; version: string;
  kind: 'builtin'; maturity: 'planned'; resources: readonly string[];
}>;
// Entries are reserved slots, not executable plugins.
export const catalog: readonly Manifest[] = [
  {id:'intel',name:'AI 情报中心',description:'追踪 ChatGPT、Codex、OpenAI 模型与会员权益变化',dependencies:[],category:'情报',version:'0.1.0',kind:'builtin',maturity:'planned',resources:[]},
  {id:'intel.openai',name:'OpenAI 情报',description:'ChatGPT、Codex、模型发布与订阅权益',parent:'intel',dependencies:[],category:'情报',version:'0.1.0',kind:'builtin',maturity:'planned',resources:[]},
  {id:'network',name:'网络诊断中心',description:'本机、运营商、代理与目标服务的网络质量',dependencies:[],category:'工具',version:'0.1.0',kind:'builtin',maturity:'planned',resources:[]},
  {id:'network.local',name:'本机诊断',description:'网卡、网关、DNS 与代理状态',parent:'network',dependencies:[],category:'工具',version:'0.1.0',kind:'builtin',maturity:'planned',resources:[]},
  {id:'network.trace',name:'路由追踪',description:'NextTrace / MTR 逐跳测量',parent:'network',dependencies:['network.local'],category:'工具',version:'0.1.0',kind:'builtin',maturity:'planned',resources:[]},
  {id:'network.probe',name:'全球探针',description:'Globalping 远程对照测量',parent:'network',dependencies:[],category:'工具',version:'0.1.0',kind:'builtin',maturity:'planned',resources:[]},
];
