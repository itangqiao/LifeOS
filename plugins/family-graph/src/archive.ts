import {parseFamily,changeFocus,type Family} from './model.ts';
const MAX=128*1024;
export const ARCHIVE_FORMAT='lifeos.family';
function obj(x:unknown):Record<string,unknown> {
  if(!x||typeof x!=='object'||Array.isArray(x)) throw Error('invalid object');
  return x as Record<string,unknown>;
}
function exact(o:Record<string,unknown>,keys:string[]) {
  if(Object.keys(o).some(k=>!keys.includes(k))||keys.some(k=>!Object.hasOwn(o,k))) throw Error('invalid fields');
}
export function decodeFamily(input:Buffer):Family {
  if(input.length>MAX) throw Error('archive exceeds size limit');
  const raw=obj(JSON.parse(input.toString('utf8')));
  if(Object.hasOwn(raw,'format')||Object.hasOwn(raw,'version')) {
    exact(raw,['format','version','family']);
    if(raw.format!==ARCHIVE_FORMAT||raw.version!==1) throw Error('unsupported archive');
    return parseFamily(raw.family);
  }
  return parseFamily(raw);
}
export function encodeFamily(family:Family):Buffer {
  const f=parseFamily(family);
  // Directional titles are canonical. Do not serialize the projected legacy
  // field or duplicate it across viewpoints.
  const data={format:ARCHIVE_FORMAT,version:1,family:{...f,people:f.people.map(({localTitle,...p})=>p)}};
  const bytes=Buffer.from(JSON.stringify(data,null,2)+'\n');
  if(bytes.length>MAX) throw Error('archive exceeds size limit');
  return bytes;
}
export function applyEdits(input:Family,patch:unknown):Family {
  if(!Array.isArray(patch)||!patch.length||patch.length>80) throw Error('invalid edit batch');
  let family=decodeFamily(encodeFamily(input));
  for(const raw of patch) {
    const o=obj(raw);
    // Strip projected fields; directional titles are the only write source.
    const people=family.people.map(({localTitle,...p})=>p);
    const titles=family.titles??[];
    const base={...family,people,titles};
    switch(o.op) {
      case 'add-person': {
        exact(o,['op','person']);
        const p=obj(o.person);
        if(Object.hasOwn(p,'localTitle')) throw Error('use set-title');
        family=parseFamily({...base,people:[...people,p]});break;
      }
      case 'update-person': {
        exact(o,['op','person']);
        const p=obj(o.person);
        if(Object.hasOwn(p,'localTitle')||!people.some(x=>x.id===p.id)) throw Error('invalid person update');
        family=parseFamily({...base,people:people.map(x=>x.id===p.id?p:x)});break;
      }
      case 'remove-person': {
        exact(o,['op','id']);
        if(!people.some(p=>p.id===o.id)||family.focus===o.id||family.links.some(l=>l.from===o.id||l.to===o.id)||titles.some(t=>t.from===o.id||t.to===o.id)) throw Error('remove explicit references and change focus first');
        family=parseFamily({...base,people:people.filter(p=>p.id!==o.id)});break;
      }
      case 'add-link': {
        exact(o,['op','link']);
        family=parseFamily({...base,links:[...family.links,o.link]});break;
      }
      case 'remove-link': {
        exact(o,['op','from','to']);
        const matches=(l:Family['links'][number])=>l.from===o.from&&l.to===o.to||l.kind==='spouse'&&l.from===o.to&&l.to===o.from;
        if(!family.links.some(matches)) throw Error('unknown link');
        family=parseFamily({...base,links:family.links.filter(l=>!matches(l))});break;
      }
      case 'set-title': {
        exact(o,['op','from','to','title']);
        family=parseFamily({...base,titles:[...titles.filter(t=>t.from!==o.from||t.to!==o.to),{from:o.from,to:o.to,title:o.title}]});break;
      }
      case 'remove-title': {
        exact(o,['op','from','to']);
        if(!titles.some(t=>t.from===o.from&&t.to===o.to)) throw Error('unknown title');
        family=parseFamily({...base,titles:titles.filter(t=>t.from!==o.from||t.to!==o.to)});break;
      }
      case 'set-family-title': {
        exact(o,['op','title']);
        if(typeof o.title!=='string'||o.title.length>40)throw Error('invalid family title');
        const title=o.title.trim(),next={...base};
        if(title)next.title=title;else delete next.title;
        family=parseFamily(next);break;
      }
      case 'set-generation-word': {
        exact(o,['op','generation','word']);
        if(typeof o.generation!=='number'||!Number.isInteger(o.generation)||o.generation < -12||o.generation > 12||typeof o.word!=='string'||o.word.length>2)throw Error('invalid generation word');
        const words={...(family.generationWords??{})},key=String(o.generation),word=o.word.trim();
        if(word)words[key]=word;else delete words[key];
        family=parseFamily({...base,generationWords:words});break;
      }
      case 'set-focus': {
        exact(o,['op','id']);
        if(typeof o.id!=='string') throw Error('invalid focus');
        family=changeFocus(family,o.id);break;
      }
      default: throw Error('unknown edit operation');
    }
  }
  return decodeFamily(encodeFamily(family));
}
