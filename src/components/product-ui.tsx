'use client';
import type {ReactNode} from 'react';
export function ProductSkeleton({label,rows=3}:{label:string;rows?:number}){
 return <div aria-label={label} aria-busy="true" className="plugin-skeleton">{Array.from({length:rows},(_,i)=><div key={i}/>)}</div>;
}
export function ProductStatus({tone='neutral',children}:{tone?:'neutral'|'success'|'warning';children:ReactNode}){
 return <span className={'status '+(tone==='success'?'on':tone==='warning'?'warning':'')}>{children}</span>;
}
export function ProductTabs<T extends string>({items,value,onChange,disabled,label}:{items:readonly {id:T;label:string}[];value:T;onChange:(id:T)=>void;disabled?:boolean;label:string}){
 return <div className="tabs product-tabs" role="group" aria-label={label}>{items.map(item=><button type="button" key={item.id} className={value===item.id?'active':''} aria-pressed={value===item.id} disabled={disabled&&value!==item.id} onClick={()=>onChange(item.id)}>{item.label}</button>)}</div>;
}
