import { projectReceiptFixture,type ReceiptIdentity,type ReceiptProjection } from './job-receipt.ts';
export type LifecyclePreview={source:'untrusted-fixture';receipt:ReceiptProjection;cancel:{candidate:boolean;reason:string;executionAllowed:false};disable:{candidate:boolean;reason:string;executionAllowed:false};remove:{candidate:boolean;reason:string;executionAllowed:false};nextSteps:string[];terminalConfirmed:false};
/** Offline advisory only. A fixture terminal event cannot establish an actual stopped process. */
export function previewLifecycle(request:unknown,identity:ReceiptIdentity,raw:unknown):LifecyclePreview{
 const receipt=projectReceiptFixture(request,identity,raw);
 const active=receipt.state==='running',terminal=['completed','failed','cancelled'].includes(receipt.state);
 return {source:'untrusted-fixture',receipt,
  cancel:{candidate:active,reason:active?'运行样例可提出取消意图':'样例无活动运行',executionAllowed:false},
  disable:{candidate:!active,reason:active?'先阻止新调度并确认活动运行终结':'仍需权威调度门与运行收据',executionAllowed:false},
  remove:{candidate:terminal,reason:terminal?'仍需权威停止确认、资源归属及保留策略':'先完成停用与未决运行核查',executionAllowed:false},
  nextSteps:['核实安装版本、批准及运行身份','停止接受新调度','由权威执行器取消或等待活动任务','核实实际终止与未决收据','独立确认卸载范围及数据保留策略'],
  terminalConfirmed:false};
}
