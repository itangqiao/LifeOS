import type { Relation } from './model.ts';
export type Region = 'luzhou' | 'hejiang' | 'hejiang-history' | 'yongchuan';
export const SOURCES = {
  luzhou: {region:'泸州（地方媒体）',title:'大泸州网，2016-02-09，亲戚称呼整理',url:'https://read01.com/M7d6d.html'},
  hejiang: {region:'合江（方言介绍转载）',title:'泸州市合江县方言介绍，2021-12-17，亲属称呼部分',url:'https://www.sohu.com/a/509164472_121119017'}
,
  'hejiang-history': {region:'合江（民国历史记载）',title:'《民国合江县志》方言篇',url:'https://www.shidianguji.com/book/7502600436436697128/chapter/1lhqcotk488au'},
  yongchuan: {region:'重庆永川（1940 年调查）',title:'杨时逢《四川方言中的几个常用的语汇》，1982，53(1):113–128',url:'https://www1.ihp.sinica.edu.tw/Publications/Bulletin/170/Article/631'}
} as const;
export type DialectEntry = {path:string; term:string; region:Region; usage:'general'|'reference'|'historical'; note?:string};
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
,
  {path:'妈妈',term:'老妈',region:'hejiang',usage:'general'},
  {path:'妈妈',term:'娘',region:'hejiang',usage:'general'},
  {path:'爸爸',term:'大大',region:'hejiang',usage:'general'},
  {path:'老公的爸爸',term:'老人公',region:'hejiang',usage:'reference'},
  {path:'老婆的爸爸',term:'老丈人',region:'hejiang',usage:'reference'},
  {path:'老公',term:'门前人',region:'hejiang',usage:'reference'},
  {path:'老婆',term:'屋头的',region:'hejiang',usage:'reference'},
  {path:'儿子的儿子',term:'孙孙',region:'luzhou',usage:'general'},
  {path:'儿子的女儿',term:'孙孙',region:'luzhou',usage:'general'},
  {path:'爸爸的爸爸的爸爸',term:'祖祖',region:'luzhou',usage:'general'},
  {path:'爸爸',term:'大',region:'hejiang-history',usage:'historical'},
  {path:'妈妈',term:'母母',region:'hejiang-history',usage:'historical'},
  {path:'妈妈的妈妈',term:'家婆',region:'hejiang-history',usage:'historical'},
  {path:'妈妈的爸爸',term:'家公',region:'hejiang-history',usage:'historical'},
  {path:'爸爸的爸爸的爸爸',term:'祖祖',region:'hejiang-history',usage:'historical'},
  {path:'爸爸的爸爸的爸爸的爸爸',term:'天天',region:'hejiang-history',usage:'historical'},
  {path:'老婆的爸爸',term:'老丈人',region:'luzhou',usage:'reference',note:'地方资料记载面称爸爸；此条为背称候选'},
  {path:'老婆的妈妈',term:'老丈母',region:'luzhou',usage:'reference'},
  {path:'老公的爸爸',term:'公公',region:'luzhou',usage:'reference'},
  {path:'老公的妈妈',term:'婆婆',region:'luzhou',usage:'reference'},
  {path:'爸爸的爸爸',term:'公',region:'hejiang-history',usage:'historical'},
  {path:'爸爸的妈妈',term:'婆',region:'hejiang-history',usage:'historical'},
  {path:'妈妈的妈妈',term:'家家',region:'hejiang-history',usage:'historical'},
  {path:'爸爸的爸爸的妈妈',term:'祖祖',region:'hejiang-history',usage:'historical'},
  {path:"爸爸",term:"爹",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"妈妈",term:"妈",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"爸爸的爸爸",term:"公",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"爸爸的妈妈",term:"婆婆",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"老公的爸爸",term:"家爷",region:'yongchuan',usage:'historical',note:"原表公公栏，家字方言读音见原文；今用待确认"},
  {path:"老公的妈妈",term:"家娘",region:'yongchuan',usage:'historical',note:"原表婆婆栏，家字方言读音见原文；今用待确认"},
  {path:"老公",term:"男人",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"老婆",term:"婆娘",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"老婆",term:"女人",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"儿子",term:"娃儿",region:'yongchuan',usage:'historical',note:"1940 年永川调查记录；今用待确认"},
  {path:"女儿",term:"妹子",region:'yongchuan',usage:'historical',note:"原表女儿栏；原文另有音标，今用待确认"},
  // 2026-12-14: attested regional variants; exact paths, no archive writes.
  {"path":"爸爸的哥哥","term":"嗒","region":"luzhou","usage":"general","note":"地方媒体记录的音写，实际字形及发音依家庭习惯"},
  {"path":"爸爸的弟弟","term":"排行＋嗒","region":"luzhou","usage":"general","note":"按兄弟实际排行，如四嗒；占位形式"},
  {"path":"爸爸的姐姐","term":"姑姑","region":"luzhou","usage":"general"},
  {"path":"爸爸的姐姐","term":"排行＋姑姑","region":"luzhou","usage":"general"},
  {"path":"妈妈的姐姐","term":"姨妈","region":"luzhou","usage":"general"},
  {"path":"爸爸的妹妹","term":"姑姑","region":"luzhou","usage":"general"},
  {"path":"爸爸的妹妹","term":"排行＋姑姑","region":"luzhou","usage":"general"},
  {"path":"妈妈的妹妹","term":"姨妈","region":"luzhou","usage":"general"},
  {"path":"妈妈的哥哥","term":"舅舅","region":"luzhou","usage":"general"},
  {"path":"妈妈的哥哥","term":"排行＋舅","region":"luzhou","usage":"general"},
  {"path":"妈妈的弟弟","term":"舅舅","region":"luzhou","usage":"general"},
  {"path":"妈妈的弟弟","term":"排行＋舅","region":"luzhou","usage":"general"},
  {"path":"弟弟的老婆","term":"弟妹","region":"luzhou","usage":"general"},
  {"path":"姐姐的老公","term":"姐夫","region":"luzhou","usage":"general"},
  {"path":"姐姐的老公","term":"哥哥","region":"luzhou","usage":"general"},
  {"path":"妹妹","term":"幺妹儿","region":"luzhou","usage":"general"},
  {"path":"妹妹的老公","term":"妹弟","region":"luzhou","usage":"general"},
  {"path":"老婆的妹妹","term":"小姨子","region":"luzhou","usage":"general"},
  {"path":"老婆的哥哥","term":"大舅子","region":"luzhou","usage":"general"},
  {"path":"老婆的弟弟","term":"小舅子","region":"luzhou","usage":"general"},
  {"path":"儿子的老婆","term":"儿媳妇","region":"luzhou","usage":"general"},
  {"path":"儿子的儿子","term":"孙儿","region":"luzhou","usage":"general"},
  {"path":"女儿的儿子","term":"外孙","region":"luzhou","usage":"general"},
  {"path":"女儿的女儿","term":"外孙女","region":"luzhou","usage":"general"},
  {"path":"爸爸的哥哥的儿子","term":"堂哥","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的哥哥的儿子","term":"堂弟","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的哥哥的女儿","term":"堂姐","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的哥哥的女儿","term":"堂妹","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的弟弟的儿子","term":"堂哥","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的弟弟的儿子","term":"堂弟","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的弟弟的女儿","term":"堂姐","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的弟弟的女儿","term":"堂妹","region":"luzhou","usage":"general","note":"相对于本人实际长幼选择，路径本身不含堂亲排行"},
  {"path":"爸爸的姐姐的儿子","term":"老表","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的姐姐的儿子","term":"表哥","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的姐姐的儿子","term":"表弟","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的姐姐的女儿","term":"表姐","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的姐姐的女儿","term":"表妹","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的妹妹的儿子","term":"老表","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的妹妹的儿子","term":"表哥","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的妹妹的儿子","term":"表弟","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的妹妹的女儿","term":"表姐","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"爸爸的妹妹的女儿","term":"表妹","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的哥哥的儿子","term":"老表","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的哥哥的儿子","term":"表哥","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的哥哥的儿子","term":"表弟","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的哥哥的女儿","term":"表姐","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的哥哥的女儿","term":"表妹","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的弟弟的儿子","term":"老表","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的弟弟的儿子","term":"表哥","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的弟弟的儿子","term":"表弟","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的弟弟的女儿","term":"表姐","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的弟弟的女儿","term":"表妹","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的姐姐的儿子","term":"老表","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的姐姐的儿子","term":"表哥","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的姐姐的儿子","term":"表弟","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的姐姐的女儿","term":"表姐","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的姐姐的女儿","term":"表妹","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的妹妹的儿子","term":"老表","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的妹妹的儿子","term":"表哥","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的妹妹的儿子","term":"表弟","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的妹妹的女儿","term":"表姐","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"妈妈的妹妹的女儿","term":"表妹","region":"luzhou","usage":"general","note":"按本人和表亲实际长幼选择"},
  {"path":"老婆的妈妈","term":"丈母娘","region":"luzhou","usage":"reference"},
  {"path":"老公的爸爸","term":"老公公","region":"luzhou","usage":"reference"},
  {"path":"老公的妈妈","term":"老婆婆","region":"luzhou","usage":"reference"},
  {"path":"老婆的爸爸","term":"爸爸","region":"luzhou","usage":"general","note":"面称"},
  {"path":"老婆的妈妈","term":"妈","region":"luzhou","usage":"general","note":"面称"},
  {"path":"老公的爸爸","term":"爸爸","region":"luzhou","usage":"general","note":"面称"},
  {"path":"老公的妈妈","term":"妈","region":"luzhou","usage":"general","note":"面称"},
  {"path":"爸爸的哥哥","term":"伯伯","region":"hejiang","usage":"general"},
  {"path":"爸爸的哥哥","term":"排行＋爸","region":"hejiang","usage":"general"},
  {"path":"爸爸的哥哥","term":"排行＋伯","region":"hejiang","usage":"general"},
  {"path":"妈妈的哥哥","term":"舅舅","region":"hejiang","usage":"general"},
  {"path":"妈妈的哥哥","term":"母舅","region":"hejiang","usage":"general"},
  {"path":"妈妈的哥哥","term":"排行＋母儿","region":"hejiang","usage":"general"},
  {"path":"妈妈的哥哥的老婆","term":"舅妈","region":"hejiang","usage":"general"},
  {"path":"妈妈的哥哥的老婆","term":"舅娘","region":"hejiang","usage":"general"},
  {"path":"爸爸的弟弟","term":"叔叔","region":"hejiang","usage":"general"},
  {"path":"爸爸的弟弟","term":"排行＋爸","region":"hejiang","usage":"general"},
  {"path":"妈妈的弟弟","term":"舅舅","region":"hejiang","usage":"general"},
  {"path":"妈妈的弟弟","term":"母舅","region":"hejiang","usage":"general"},
  {"path":"妈妈的弟弟","term":"排行＋母儿","region":"hejiang","usage":"general"},
  {"path":"妈妈的弟弟的老婆","term":"舅妈","region":"hejiang","usage":"general"},
  {"path":"妈妈的弟弟的老婆","term":"舅娘","region":"hejiang","usage":"general"},
  {"path":"爸爸的姐姐","term":"娘娘","region":"hejiang","usage":"general","note":"姑妈可用于婚后；老子为地方称谓，需家庭确认"},
  {"path":"爸爸的姐姐","term":"老子","region":"hejiang","usage":"general","note":"姑妈可用于婚后；老子为地方称谓，需家庭确认"},
  {"path":"爸爸的姐姐","term":"姑妈","region":"hejiang","usage":"general","note":"姑妈可用于婚后；老子为地方称谓，需家庭确认"},
  {"path":"妈妈的姐姐","term":"娘娘","region":"hejiang","usage":"general"},
  {"path":"妈妈的姐姐","term":"姨妈","region":"hejiang","usage":"general"},
  {"path":"妈妈的姐姐的老公","term":"姨父","region":"hejiang","usage":"general"},
  {"path":"妈妈的姐姐的老公","term":"姨伯","region":"hejiang","usage":"general"},
  {"path":"妈妈的姐姐的老公","term":"姨叔","region":"hejiang","usage":"general"},
  {"path":"爸爸的妹妹","term":"娘娘","region":"hejiang","usage":"general","note":"姑妈可用于婚后；老子为地方称谓，需家庭确认"},
  {"path":"爸爸的妹妹","term":"老子","region":"hejiang","usage":"general","note":"姑妈可用于婚后；老子为地方称谓，需家庭确认"},
  {"path":"爸爸的妹妹","term":"姑妈","region":"hejiang","usage":"general","note":"姑妈可用于婚后；老子为地方称谓，需家庭确认"},
  {"path":"妈妈的妹妹","term":"娘娘","region":"hejiang","usage":"general"},
  {"path":"妈妈的妹妹","term":"姨妈","region":"hejiang","usage":"general"},
  {"path":"妈妈的妹妹的老公","term":"姨父","region":"hejiang","usage":"general"},
  {"path":"妈妈的妹妹的老公","term":"姨伯","region":"hejiang","usage":"general"},
  {"path":"妈妈的妹妹的老公","term":"姨叔","region":"hejiang","usage":"general"},
  {"path":"爸爸","term":"爹","region":"hejiang","usage":"general"},
  {"path":"爸爸","term":"伯伯","region":"hejiang","usage":"general"},
  {"path":"爸爸","term":"爷","region":"hejiang","usage":"general"},
  {"path":"妈妈","term":"老娘","region":"hejiang","usage":"general"},
  {"path":"老婆的妈妈","term":"老丈母","region":"hejiang","usage":"reference"},
  {"path":"老公的妈妈","term":"老婆婆","region":"hejiang","usage":"reference","note":"老妈儿可能带戏称语气"},
  {"path":"老公的妈妈","term":"老妈儿","region":"hejiang","usage":"reference","note":"老妈儿可能带戏称语气"},
  {"path":"老公","term":"男人","region":"hejiang","usage":"reference","note":"后者为有子女时的称呼"},
  {"path":"老公","term":"毛儿的爹","region":"hejiang","usage":"reference","note":"后者为有子女时的称呼"},
  {"path":"老婆","term":"媳妇儿","region":"hejiang","usage":"reference","note":"最后一项为有子女时的称呼"},
  {"path":"老婆","term":"老婆","region":"hejiang","usage":"reference","note":"最后一项为有子女时的称呼"},
  {"path":"老婆","term":"女人","region":"hejiang","usage":"reference","note":"最后一项为有子女时的称呼"},
  {"path":"老婆","term":"婆娘","region":"hejiang","usage":"reference","note":"最后一项为有子女时的称呼"},
  {"path":"老婆","term":"毛儿的妈","region":"hejiang","usage":"reference","note":"最后一项为有子女时的称呼"},
  {"path":"妈妈的爸爸","term":"家家","region":"hejiang","usage":"general","note":"同一词亦可称外祖母"},
  {"region":"luzhou","path":"爸爸","term":"爸爸","usage":"general"},
  {"region":"luzhou","path":"妈妈","term":"妈妈","usage":"general"},
  {"region":"luzhou","path":"爸爸的爸爸","term":"爷爷","usage":"general"},
  {"region":"luzhou","path":"爸爸的妈妈","term":"奶奶","usage":"general"},
  {"region":"luzhou","path":"妈妈的妈妈","term":"外婆","usage":"general"},
  {"region":"luzhou","path":"女儿的老公","term":"女婿","usage":"general"},
  {"region":"luzhou","path":"儿子的女儿","term":"孙女","usage":"general"},
  {"region":"luzhou","path":"哥哥","term":"哥哥","usage":"general"},
  {"region":"luzhou","path":"姐姐","term":"姐姐","usage":"general"},
  {"region":"luzhou","path":"弟弟","term":"弟弟","usage":"general"},
  {"region":"luzhou","path":"妹妹","term":"妹妹","usage":"general"},
  {"region":"hejiang","path":"妈妈的爸爸","term":"外公","usage":"general"},
  {"region":"hejiang","path":"妈妈的妈妈","term":"外婆","usage":"general"},
  {"region":"hejiang","path":"爸爸的爸爸","term":"爷爷","usage":"general"},
  {"region":"hejiang","path":"爸爸的妈妈","term":"奶奶","usage":"general"},
  {"region":"hejiang","path":"爸爸的哥哥","term":"大爸","usage":"general","note":"按实际排行；大爸为例"},
  {"region":"hejiang","path":"爸爸的哥哥","term":"大伯","usage":"general","note":"按实际排行；大伯为例"}
];
export function dialectCandidates(relation: Relation, region?:Region): DialectEntry[] {
  // A truncated/ambiguous graph may have multiple roles. Keep the seed dictionary
  // conservative: only a single explicit path and a resolved standard relation.
  if(relation.status!=='resolved'||relation.path.length!==1) return [];
  return DIALECT.filter(x=>x.path===relation.path[0]&&x.usage!=='historical'&&(!region||x.region===region));
}

/** Search is for dictionary browsing, independent of resolved relationship paths.
 * Historical entries are returned only in the explicitly requested scope. */
export function searchDialect(query:string,scope:'modern'|'historical'|'all'='modern',region?:Region){
 if(typeof query!=='string'||query.length>120||!['modern','historical','all'].includes(scope)||(region!==undefined&&!Object.hasOwn(SOURCES,region)))throw Error('invalid dictionary query');
 const q=query.normalize('NFKC').trim().toLowerCase();
 return DIALECT.filter(e=>(scope==='all'||(scope==='historical')===(e.usage==='historical'))&&(!region||e.region===region)&&[e.path,e.term,SOURCES[e.region].region].some(x=>x.normalize('NFKC').toLowerCase().includes(q))).map(e=>({...e,source:{...SOURCES[e.region]}}));
}

/** Align both regional dictionaries by explicit kinship path. Search matches
 * either side, retaining the other side's entries for that same path. */
export function compareDialect(query:string,left:Region,right:Region,scope:'modern'|'historical'|'all'='all'){
 if(!Object.hasOwn(SOURCES,left)||!Object.hasOwn(SOURCES,right)||left===right)throw Error('choose two distinct regions');
 const a=searchDialect('',scope,left),b=searchDialect('',scope,right);
 const paths=new Set([...searchDialect(query,scope,left),...searchDialect(query,scope,right)].map(e=>e.path));
 return [...paths].sort((x,y)=>x.localeCompare(y,'zh-CN')).map(path=>({path,left:a.filter(e=>e.path===path),right:b.filter(e=>e.path===path)}));
}

/** Explicit relation comparison, including labelled historical evidence. Ambiguous
 * or unresolved relations never receive inferred regional titles. */
export function compareRelationDialect(relation:Relation,left:Region,right:Region,scope:'modern'|'historical'|'all'='all'){
 const rows=compareDialect('',left,right,scope);
 if(relation.status!=='resolved'||relation.path.length!==1)return {status:'uncertain' as const,left:[],right:[]};
 const row=rows.find(x=>x.path===relation.path[0]);
 return {status:'resolved' as const,left:row?.left??[],right:row?.right??[]};
}
