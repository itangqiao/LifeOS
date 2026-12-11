'use client';
import {useMemo,useState} from 'react';
import {calculateKinship,regionalKinship,relationKeys} from '@/plugins/family-graph/src/kinship-calculator';
import type {Region} from '@/plugins/family-graph/src/dialect';
import styles from './family-product-workspace.module.css';
type Word=typeof relationKeys[number][1][number];
export default function FamilyKinshipCalculator({region,compare,initialSex}:{region?:Region;compare?:Region;initialSex?:'male'|'female'|'unknown'}){
 const [chain,setChain]=useState<Word[]>([]),[sex,setSex]=useState<0|1|null>(initialSex==='male'?1:initialSex==='female'?0:null);
 const result=useMemo(()=>sex===null||!chain.length?null:calculateKinship(chain,sex),[chain,sex]);
 const local=region&&chain.length?regionalKinship(chain,region):[],other=compare&&chain.length?regionalKinship(chain,compare):[];
 const regional=(entries:ReturnType<typeof regionalKinship>)=>entries.length?entries.map(e=>e.term+'（'+(e.usage==='historical'?'历史记载':'地方候选')+'）').join(' / '):'暂无对应资料';
 return <section className={styles.calculator} aria-label="称谓计算器"><div className={styles.calcInputs}><h2>称谓计算器</h2><p className="muted">无需录入家谱，逐步选择关系，即可计算双方称谓。</p><div className={styles.calcGroup}><span>我是</span><div role="group" aria-label="计算器性别"><button type="button" aria-pressed={sex===1} onClick={()=>setSex(1)}>男</button><button type="button" aria-pressed={sex===0} onClick={()=>setSex(0)}>女</button></div></div>
 {relationKeys.map(([label,keys])=><div key={label} className={styles.calcGroup}><span>{label}</span><div>{keys.map(word=><button type="button" key={word} disabled={chain.length>=12} onClick={()=>setChain(c=>[...c,word])}>{word}</button>)}</div></div>)}
 <div className={styles.controls}><button type="button" className="btn" disabled={!chain.length} onClick={()=>setChain(c=>c.slice(0,-1))}>退一步</button><button type="button" className="btn" disabled={!chain.length} onClick={()=>setChain([])}>清空计算</button></div></div>
 <div className={styles.calcResult} aria-live="polite"><div className={styles.calcChain}><b>我</b>{chain.map((word,i)=><span key={i}>→ {word}</span>)}</div>{!chain.length?<p className="muted">点击关系开始计算。</p>:sex===null?<p>请选择自己的性别，便于推算双向称谓。</p>:result&&<><div><small>我该叫 TA</small><strong className={styles.calcTerm}>{result.forward.join(' / ')||'称谓待确认'}</strong></div><div className={styles.calcFacts}><div><small>TA 叫我</small><b>{result.reverse.join(' / ')||'称谓待确认'}</b></div><div><small>辈分</small><b>{result.generation===0?'同辈':result.generation>0?'长 '+result.generation+' 辈':'晚 '+(-result.generation)+' 辈'}</b></div></div>{region&&<p>地区候选：{regional(local)}</p>}{compare&&<p>对照地区：{regional(other)}</p>}<p className="muted">多种称谓需结合长幼与家庭习惯确认；计算过程不修改家谱。</p></>}</div></section>;
}
