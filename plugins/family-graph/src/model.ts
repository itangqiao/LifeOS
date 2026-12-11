export type Sex = 'male' | 'female' | 'unknown';
export type Person = { id: string; name: string; sex: Sex; birthYear?: number; note?:string; localTitle?: string };
export type ParentType = 'biological'|'adoptive'|'step'|'unspecified';
export type Link = {from:string;to:string;kind:'parent';parentType?:ParentType}|{from:string;to:string;kind:'spouse';parentType?:never};
export type FamilyTitle = {from:string;to:string;title:string};
export type Family = { focus: string; people: Person[]; links: Link[]; titles?:FamilyTitle[]; title?:string; generationWords?:Record<string,string> };
export type Calculator = (options: {text: string; sex: number; type: 'default'}) => string[];
const idPattern = /^[a-zA-Z0-9_-]{1,40}$/;
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid record');
  return value as Record<string, unknown>;
}
function label(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) throw Error('invalid text');
  return value.trim();
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !idPattern.test(value)) throw Error('invalid id');
  return value;
}
export function parseFamily(value: unknown): Family {
  const raw = record(value);
  if (!Array.isArray(raw.people) || !raw.people.length || raw.people.length > 80 || !Array.isArray(raw.links) || raw.links.length > 160) throw Error('family size out of range');
  const ids = new Set<string>();
  const people = raw.people.map((item): Person => {
    const p = record(item), key = id(p.id);
    if (ids.has(key)) throw Error('duplicate person');
    ids.add(key);
    if (p.sex !== 'male' && p.sex !== 'female' && p.sex !== 'unknown') throw Error('invalid sex');
    const year=p.birthYear;
    if(year!==undefined&&(typeof year!=='number'||!Number.isInteger(year)||year<1||year>9999)) throw Error('invalid birth year');
    const note=p.note===undefined?undefined:label(p.note,120);
    return {id:key, ...(year===undefined?{}:{birthYear:year}), name:label(p.name,60), sex:p.sex, ...(note===undefined?{}:{note}), ...(p.localTitle === undefined ? {} : {localTitle:label(p.localTitle,60)})};
  });
  const focus = id(raw.focus);
  const familyTitle=raw.title===undefined?undefined:label(raw.title,40);
  const generationWords:Record<string,string>={};
  if(raw.generationWords!==undefined){
    const words=record(raw.generationWords);
    for(const [key,value] of Object.entries(words)){
      const generation=Number(key);
      if(!/^(?:0|[1-9]|1[0-2]|-(?:[1-9]|1[0-2]))$/.test(key)||String(generation)!==key||!Number.isInteger(generation)||generation < -12||generation > 12)throw Error('invalid generation word key');
      generationWords[key]=label(value,2);
    }
  }
  if (!ids.has(focus)) throw Error('unknown focus');
  const seen = new Set<string>();
  const links = raw.links.map((item): Link => {
    const l = record(item), from = id(l.from), to = id(l.to);
    if (!ids.has(from) || !ids.has(to) || from === to) throw Error('invalid link endpoints');
    if (l.kind !== 'parent' && l.kind !== 'spouse') throw Error('invalid link kind');
    const pair = [from,to].sort().join(':');
    if (seen.has(pair)) throw Error('duplicate or conflicting link');
    seen.add(pair);
    if(l.kind==='spouse') {
      if(l.parentType!==undefined) throw Error('parent type on spouse link');
      return {from,to,kind:'spouse'};
    }
    const t=l.parentType;
    if(t!==undefined&&t!=='biological'&&t!=='adoptive'&&t!=='step'&&t!=='unspecified') throw Error('invalid parent type');
    return {from,to,kind:'parent',...(t===undefined?{}:{parentType:t})};
  });
  // Parent edges are directed; spouse edges do not imply parenthood.
  const visiting = new Set<string>(), done = new Set<string>();
  function visit(key: string) {
    if (visiting.has(key)) throw Error('parent cycle');
    if (done.has(key)) return;
    visiting.add(key);
    for (const l of links) if (l.kind === 'parent' && l.from === key) visit(l.to);
    visiting.delete(key); done.add(key);
  }
  for (const p of people) visit(p.id);
  const entries=raw.titles??[];
  if(!Array.isArray(entries)||entries.length>640) throw Error('invalid family titles');
  const titles=new Map<string,FamilyTitle>();
  const key=(from:string,to:string)=>from+':'+to;
  for(const item of entries) {
    const t=record(item),from=id(t.from),to=id(t.to);
    if(from===to||!ids.has(from)||!ids.has(to)) throw Error('invalid title endpoints');
    if(titles.has(key(from,to))) throw Error('duplicate family title');
    titles.set(key(from,to),{from,to,title:label(t.title,60)});
  }
  // Migrate legacy localTitle to its original directional viewpoint.
  for(const p of people) if(p.localTitle!==undefined) {
    if(p.id===focus) throw Error('self title is reserved');
    const existing=titles.get(key(focus,p.id));
    if(existing&&existing.title!==p.localTitle) throw Error('conflicting family title');
    if(!existing) titles.set(key(focus,p.id),{from:focus,to:p.id,title:p.localTitle});
  }
  if(titles.size>640) throw Error('too many family titles');
  return {focus,...(familyTitle===undefined?{}:{title:familyTitle}),...(Object.keys(generationWords).length?{generationWords}:{}),people:people.map(({localTitle,...p})=>{
    const title=titles.get(key(focus,p.id))?.title;
    return {...p,...(title===undefined?{}:{localTitle:title})};
  }),links,...(titles.size?{titles:[...titles.values()]}:{})};
}
type Step = {to:string; word:string; known:boolean; edge:'up'|'down'|'spouse';parentType?:ParentType};
export type Relation = {person:Person; path:string[]; titles:string[]; status:'self'|'resolved'|'uncertain'|'disconnected'};
/** Cache only within a single trusted generation/query. Bound cache size and
 * retain independent returned arrays; no personal data is written to disk. */
export function memoizeCalculator(calculate:Calculator):Calculator {
  const cache=new Map<string,string[]>();
  return options=>{
    const k=JSON.stringify([options.sex,options.type,options.text]);
    const existing=cache.get(k);
    if(existing) return [...existing];
    const result=calculate(options);
    if(!Array.isArray(result)||result.length>100||result.some(t=>typeof t!=='string'||t.length>100)) throw Error('invalid calculator result');
    if(cache.size<4096) cache.set(k,[...result]);
    return [...result];
  };
}
export function derive(family: Family, calculate: Calculator, target?:string): Relation[] {
  const persons = new Map(family.people.map(p=>[p.id,p]));
  const adjacency = new Map(family.people.map(p=>[p.id,[] as Step[]]));
  const word = (target: string, male:string, female:string, unknown:string, edge:Step['edge'],parentType?:ParentType): Step => {
    const sex = persons.get(target)!.sex;
    return {to:target, word:sex==='male'?male:sex==='female'?female:unknown, known:sex!=='unknown',edge,parentType};
  };
  for (const l of family.links) {
    if (l.kind==='parent') {
      adjacency.get(l.from)!.push(word(l.to,l.parentType==='adoptive'?'养子':l.parentType==='step'?'继子':'儿子',l.parentType==='adoptive'?'养女':l.parentType==='step'?'继女':'女儿',l.parentType==='adoptive'?'养子女':l.parentType==='step'?'继子女':'子女','down',l.parentType));
      adjacency.get(l.to)!.push(word(l.from,l.parentType==='adoptive'?'养父':l.parentType==='step'?'继父':'爸爸',l.parentType==='adoptive'?'养母':l.parentType==='step'?'继母':'妈妈',l.parentType==='adoptive'?'养父母':l.parentType==='step'?'继父母':'父母','up',l.parentType));
    } else {
      adjacency.get(l.from)!.push(word(l.to,'老公','老婆','配偶','spouse'));
      adjacency.get(l.to)!.push(word(l.from,'老公','老婆','配偶','spouse'));
    }
  }
  // Keep all equal-length paths up to a bounded count. Ambiguous routes remain visible.
  const paths = new Map<string,Step[][]>([[family.focus,[[]]]]);
  const distance = new Map<string,number>([[family.focus,0]]);
  const overflow = new Set<string>();
  const queue = [family.focus];
  for (let i=0;i<queue.length;i++) {
    const current = queue[i], nextDistance=distance.get(current)!+1;
    if (nextDistance>12) continue;
    for (const step of adjacency.get(current)!) {
      if (!distance.has(step.to)) {distance.set(step.to,nextDistance); paths.set(step.to,[]); queue.push(step.to);}
      if (distance.get(step.to)!==nextDistance) continue;
      if (overflow.has(current)) overflow.add(step.to);
      const dest=paths.get(step.to)!;
      for(const path of paths.get(current)!) {
        if(dest.length>=16) {overflow.add(step.to);break;}
        dest.push([...path,step]);
      }
    }
  }
  const focusSex=persons.get(family.focus)!.sex;
  if(target!==undefined&&!persons.has(target)) throw Error('unknown target');
  // A pair of explicit parent edges identifies shared parentage. Use recorded
  // birth years only when distinct; same-year or missing data preserves ambiguity.
  function calculationWords(path:Step[]):string[] {
    const words:string[]=[];
    let current=family.focus;
    for(let i=0;i<path.length;i++) {
      const step=path[i], next=path[i+1];
      if(step.edge==='up'&&next?.edge==='down') {
        const a=persons.get(current)!,b=persons.get(next.to)!;
        if(a.birthYear!==undefined&&b.birthYear!==undefined&&a.birthYear!==b.birthYear&&b.sex!=='unknown') {
          const older=b.birthYear<a.birthYear;
          words.push(b.sex==='male'?(older?'哥哥':'弟弟'):(older?'姐姐':'妹妹'));
          current=next.to;i++;continue;
        }
      }
      words.push(step.word);current=step.to;
    }
    return words;
  }
  return family.people.filter(p=>target===undefined||p.id===target).map(person=>{
    if(person.id===family.focus) return {person,path:[],titles:['本人'],status:'self'};
    const candidates=paths.get(person.id);
    if(!candidates) return {person,path:[],titles:[],status:'disconnected'};
    const routeNames=[...new Set(candidates.map(p=>p.map(s=>s.word).join('的')))];
    // Parent -> child routes can be ambiguous (e.g. older/younger siblings).
    // Preserve calculator alternatives; never infer age from array order.
    const all=new Set<string>();
    let uncertain=overflow.has(person.id)||candidates.some(p=>p.some(s=>!s.known));
    for(const path of candidates) {
      if(path.some(s=>!s.known)) continue;
      // Never send explicit non-biological links through a calculator that
      // assumes ordinary kinship. Direct labels follow the recorded edge;
      // longer special paths remain available for manual confirmation.
      if(path.some(s=>s.parentType==='adoptive'||s.parentType==='step')) {
        if(path.length===1) all.add(path[0].word);
        else uncertain=true;
        continue;
      }
      // The calculator's traditional assumptions may collapse a parent's
      // spouse or spouse's child into a biological parent/child. The explicit
      // graph does not establish that link; preserve the observed path only.
      if(path.some((s,i)=>(s.edge==='up'&&path[i+1]?.edge==='spouse')||(s.edge==='spouse'&&path[i+1]?.edge==='down'))) {uncertain=true;continue;}
      for(const sex of focusSex==='unknown'?[0,1]:[focusSex==='male'?1:0]) {
        const result=calculate({text:calculationWords(path).join('的'),sex,type:'default'});
        if(!Array.isArray(result)||result.length>100||result.some(t=>typeof t!=='string'||t.length>100)) throw Error('invalid calculator result');
        const titles=result.filter(t=>t && t!=='自己' && t!=='本人');
        if(!titles.length) uncertain=true;
        for(const title of titles) {
          if(all.has(title)) continue;
          if(all.size>=100){uncertain=true;break;}
          all.add(title);
        }
      }
    }
    if(focusSex==='unknown' && all.size!==1) uncertain=true;
    return {person,path:routeNames,titles:[...all],status:!uncertain&&all.size===1?'resolved':'uncertain'};
  });
}

/** Family-specific titles belong to the original focus. A different focus
 * must never inherit those labels as if they were confirmed for that person. */
export function changeFocus(family:Family, focus:string):Family {
  if(!family.people.some(p=>p.id===focus)) throw Error('unknown focus');
  const original=parseFamily(family);
  if(focus===original.focus) return original;
  return parseFamily({...original,focus,people:original.people.map(({localTitle,...person})=>person)});
}
export function queryPair(family:Family, from:string, to:string, calculate:Calculator) {
  const forward=derive(changeFocus(family,from),calculate,to)[0];
  const reverse=derive(changeFocus(family,to),calculate,from)[0];
  return {from,to,forward,reverse};
}
