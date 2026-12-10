import type { Relation } from './model.ts';
export type Region = 'luzhou' | 'hejiang';
export const SOURCES = {
  luzhou: {region:'泸州（地方媒体）',title:'大泸州网，2016-02-09，亲戚称呼整理',url:'https://read01.com/M7d6d.html'},
  hejiang: {region:'合江（方言介绍转载）',title:'泸州市合江县方言介绍，2021-12-17，亲属称呼部分',url:'https://www.sohu.com/a/509164472_121119017'}
} as const;
export type DialectEntry = {path:string; term:string; region:Region; usage:'general'|'reference'; note?:string};
// A small, reviewed seed lexicon. Exact paths disambiguate homonyms; sources are
// regional descriptions, not evidence that any particular family uses a term.
export const DIALECT: readonly DialectEntry[] = [
  {path:'爸爸',term:'老汉儿',region:'luzhou',usage:'reference'},
  {path:'爸爸的爸爸',term:'爷',region:'luzhou',usage:'general'},
  {path:'爸爸的妈妈',term:'婆',region:'luzhou',usage:'general'},
  {path:'妈妈的妈妈',term:'嘎婆',region:'luzhou',usage:'general'},
  {path:'妈妈的爸爸',term:'外公',region:'luzhou',usage:'general'},
  {path:'儿子',term:'幺儿',region:'luzhou',usage:'general',note:'口语用法，具体家庭待确认'},
  {path:'女儿',term:'幺妹儿',region:'luzhou',usage:'general',note:'口语用法，具体家庭待确认'},
  {path:'爸爸',term:'老汉儿',region:'hejiang',usage:'reference',note:'资料注明子女一般不当面喊'},
  {path:'爸爸的爸爸',term:'公',region:'hejiang',usage:'general'},
  {path:'爸爸的妈妈',term:'婆',region:'hejiang',usage:'general'},
  {path:'妈妈的爸爸',term:'家公',region:'hejiang',usage:'general'},
  {path:'妈妈的妈妈',term:'家家',region:'hejiang',usage:'general'},
  {path:'老婆',term:'堂客',region:'hejiang',usage:'reference',note:'口语称呼，具体家庭待确认'}
];
export function dialectCandidates(relation: Relation, region?:Region): DialectEntry[] {
  // A truncated/ambiguous graph may have multiple roles. Keep the seed dictionary
  // conservative: only a single explicit path and a resolved standard relation.
  if(relation.status!=='resolved'||relation.path.length!==1) return [];
  return DIALECT.filter(x=>x.path===relation.path[0]&&(!region||x.region===region));
}
