'use client';
import {useMemo,useState} from 'react';
import type {Family} from '@/plugins/family-graph/src/model';
import {projectGraph} from '@/plugins/family-graph/src/projection';
import {groupPedigreeRows,type PedigreeRow} from '../model/pedigree-groups';
import styles from './family-product-workspace.module.css';

type FamilyConnectionsProps={
 family:Family;
 focus:string;
 selected:string;
 rows:readonly PedigreeRow[];
 query:string;
 onSelect:(id:string)=>void;
};

export default function FamilyConnections({family,focus,selected,rows,query,onSelect}:FamilyConnectionsProps){
 const [zoom,setZoom]=useState(1);
 const graph=useMemo(()=>projectGraph(family,{focus,selected:selected||undefined,query}),[family,focus,selected,query]);
 const groups=groupPedigreeRows(rows.filter(r=>graph.nodes.some(n=>n.id===r.id)),family);
 const pts=new Map<string,{x:number;y:number}>();let y=60;
 for(const group of groups){let max=1;group.cells.forEach((cell,i)=>{let k=0;for(const rs of cell)for(const row of rs){pts.set(row.id,{x:100+i*180,y:y+k*60});k++;}max=Math.max(max,k);});y+=max*60+25;}
 const height=Math.max(140,y);
 return <section aria-label="关系连线"><div className={styles.controls}><button className="btn" onClick={()=>setZoom(z=>Math.min(1.8,z+.2))}>放大</button><button className="btn" onClick={()=>setZoom(z=>Math.max(.6,z-.2))}>缩小</button><button className="btn" onClick={()=>setZoom(1)}>重置缩放</button><span className="muted">{graph.nodes.length} 人 · {graph.edges.length} 条已记录关系</span></div><div className={styles.scroll}><svg role="group" aria-label="家族关系连线图" viewBox={'0 0 920 '+height} width={920*zoom} height={height*zoom}>
 {graph.edges.map(e=>{const a=pts.get(e.from),b=pts.get(e.to);return a&&b?<line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.highlighted?'var(--primary)':'var(--muted)'} strokeWidth={e.highlighted?3:1.5} strokeDasharray={e.kind==='spouse'?'5 3':undefined}/>:null;})}
 {graph.nodes.map(n=>{const p=pts.get(n.id);return p?<g key={n.id} role="button" tabIndex={0} aria-label={n.name} onClick={()=>onSelect(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(n.id);}}}><rect x={p.x-70} y={p.y-20} width={140} height={40} rx={6} fill={n.selected||n.role==='focus'?'var(--accent-soft)':'var(--surface-raised)'} stroke={n.selected||n.role==='focus'?'var(--primary)':'var(--line)'}/><title>{n.name}{n.note?' · '+n.note:''}</title><text x={p.x} y={p.y+4} textAnchor="middle" fill="var(--ink)" fontSize={12}>{n.name.length>10?n.name.slice(0,10)+'…':n.name}</text></g>:null;})}
 </svg></div><p className="muted">虚线：配偶；实线：已记录亲子。高亮为一条已记录关系路径。</p></section>;
}
