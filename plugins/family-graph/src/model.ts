export type Sex = 'male' | 'female' | 'unknown';
export type Person = { id: string; name: string; sex: Sex; birthYear?: number; localTitle?: string };
export type Link = { from: string; to: string; kind: 'parent' | 'spouse' };
export type Family = { focus: string; people: Person[]; links: Link[] };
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
    return {id:key, ...(year===undefined?{}:{birthYear:year}), name:label(p.name,60), sex:p.sex, ...(p.localTitle === undefined ? {} : {localTitle:label(p.localTitle,60)})};
  });
  const focus = id(raw.focus);
  if (!ids.has(focus)) throw Error('unknown focus');
  const seen = new Set<string>();
  const links = raw.links.map((item): Link => {
    const l = record(item), from = id(l.from), to = id(l.to);
    if (!ids.has(from) || !ids.has(to) || from === to) throw Error('invalid link endpoints');
    if (l.kind !== 'parent' && l.kind !== 'spouse') throw Error('invalid link kind');
    const pair = [from,to].sort().join(':');
    if (seen.has(pair)) throw Error('duplicate or conflicting link');
    seen.add(pair);
    return {from,to,kind:l.kind};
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
  return {focus,people,links};
}
type Step = {to:string; word:string; known:boolean; edge:'up'|'down'|'spouse'};
export type Relation = {person:Person; path:string[]; titles:string[]; status:'self'|'resolved'|'uncertain'|'disconnected'};
export function derive(family: Family, calculate: Calculator, target?:string): Relation[] {
  const persons = new Map(family.people.map(p=>[p.id,p]));
  const adjacency = new Map(family.people.map(p=>[p.id,[] as Step[]]));
  const word = (target: string, male:string, female:string, unknown:string, edge:Step['edge']): Step => {
    const sex = persons.get(target)!.sex;
    return {to:target, word:sex==='male'?male:sex==='female'?female:unknown, known:sex!=='unknown',edge};
  };
  for (const l of family.links) {
    if (l.kind==='parent') {
      adjacency.get(l.from)!.push(word(l.to,'儿子','女儿','子女','down'));
      adjacency.get(l.to)!.push(word(l.from,'爸爸','妈妈','父母','up'));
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
      // The calculator's traditional assumptions may collapse a parent's
      // spouse or spouse's child into a biological parent/child. The explicit
      // graph does not establish that link; preserve the observed path only.
      if(path.some((s,i)=>(s.edge==='up'&&path[i+1]?.edge==='spouse')||(s.edge==='spouse'&&path[i+1]?.edge==='down'))) {uncertain=true;continue;}
      for(const sex of focusSex==='unknown'?[0,1]:[focusSex==='male'?1:0]) {
        const result=calculate({text:calculationWords(path).join('的'),sex,type:'default'});
        if(!Array.isArray(result)||result.length>100||result.some(t=>typeof t!=='string'||t.length>100)) throw Error('invalid calculator result');
        const titles=result.filter(t=>t && t!=='自己' && t!=='本人');
        if(!titles.length) uncertain=true;
        for(const title of titles) all.add(title);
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
  if(focus===family.focus) return family;
  return {...family,focus,people:family.people.map(({localTitle,...person})=>person)};
}
export function queryPair(family:Family, from:string, to:string, calculate:Calculator) {
  const forward=derive(changeFocus(family,from),calculate,to)[0];
  const reverse=derive(changeFocus(family,to),calculate,from)[0];
  return {from,to,forward,reverse};
}
