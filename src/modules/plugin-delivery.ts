export const deliveryPriorities=['P0','P1','P2'] as const;
export const deliveryStates=['todo','doing','blocked','done'] as const;
export const acceptanceStates=['pending','passed','failed'] as const;
export type DeliveryInput={
 pluginId:string;window:string;title:string;priority:typeof deliveryPriorities[number];
 state:typeof deliveryStates[number];pr:number|null;acceptance:typeof acceptanceStates[number];
 evidenceSha:string;steps:string;result:string;
};
export type DeliveryRow=DeliveryInput&{id:string;updatedAt:string};
export type DeliverySnapshot={revision:number;rows:DeliveryRow[]};
export type GithubDelivery={
 pr:number;title:string;branch:string;base:string;head:string;state:string;draft:boolean;
 mergeable:boolean|null;checkedAt:string;totalRuns:number;
 runs:{id:number;name:string;status:string;conclusion:string|null;attempt:number;browserSteps?:{jobId:number;name:string;conclusion:string|null}[];stepsUnavailable?:boolean}[];
};
export function deliveryConflicts(rows:DeliveryRow[]){
 const active=rows.filter(x=>x.state==='doing'||x.state==='blocked');
 return new Set(active.filter(x=>active.some(y=>y.id!==x.id&&y.pluginId===x.pluginId&&y.window!==x.window)).map(x=>x.id));
}
