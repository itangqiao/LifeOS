'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {projectThree} from '@/plugins/family-graph/src/three-projection';
import type {Family} from '@/plugins/family-graph/src/model';
import type {projectPedigree} from '@/plugins/family-graph/src/pedigree';
import type {createFamily3D} from '@/plugins/family-graph/src/g3d-adapter.mjs';
import styles from './family-product-workspace.module.css';
type Row=ReturnType<typeof projectPedigree>[number];
export default function FamilyThreeGraph({family,focus,selected,rows,visible,term,onSelect,onFallback}:{family:Family;focus:string;selected:string;rows:Row[];visible:Row[];term:(row:Row)=>string;onSelect:(id:string)=>void;onFallback:()=>void}){
 const slot=useRef<HTMLDivElement>(null),engine=useRef<ReturnType<typeof createFamily3D>|null>(null),select=useRef(onSelect);
 const [failed,setFailed]=useState(false);
 const projection=useMemo(()=>projectThree(family,focus,rows,visible.map(r=>r.id),term),[family,focus,rows,visible,term]);
 const current=useRef({projection,state:{center:focus,root:family.focus,selected}});
 useEffect(()=>{select.current=onSelect;},[onSelect]);
 useEffect(()=>{current.current={projection,state:{center:focus,root:family.focus,selected}};engine.current?.show(projection,current.current.state);},[projection,focus,family.focus,selected]);
 useEffect(()=>{
  let cancelled=false;const host=slot.current;if(!host)return;
  const observer=new MutationObserver(()=>{const c=current.current;engine.current?.show(c.projection,c.state);});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  void import('@/plugins/family-graph/src/g3d-adapter.mjs').then(({createFamily3D})=>{if(cancelled)return;const instance=createFamily3D(host,id=>select.current(id));engine.current=instance;const c=current.current;instance.show(c.projection,c.state);}).catch(()=>{if(!cancelled)setFailed(true);});
  return()=>{cancelled=true;observer.disconnect();engine.current?.dispose();engine.current=null;};
 },[]);
 return <section aria-label="3D 关系图工作区"><div ref={slot} className={styles.threeHost}/>{failed&&<p role="alert">3D 组件加载失败。</p>}<div className={styles.controls}><button type="button" className="btn" onClick={onFallback}>切换二维关系图</button><span className="muted">连线为一条已登记的关系路径 · {projection.rows.length} 人</span></div>{projection.omitted.length>0&&<section className={styles.detail}><h2>待核实或未连接成员</h2>{projection.omitted.map(id=><button className="btn" key={id} onClick={()=>onSelect(id)}>{family.people.find(p=>p.id===id)?.name}</button>)}</section>}</section>;
}
