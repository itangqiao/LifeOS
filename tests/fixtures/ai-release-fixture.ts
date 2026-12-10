import { SOURCES,type ReleaseReport,type Source } from '../../plugins/ai-intelligence/src/releases.ts';
export const checkedAt='2026-12-10T12:00:00.000Z';
export function rawRelease(source:Source,tag='v1.0.0',extra:Record<string,unknown>={}){
 return {tag_name:tag,name:'Fixture '+tag,published_at:'2026-12-10T06:00:00Z',draft:false,prerelease:false,html_url:'https://github.com/'+source.repo+'/releases/tag/'+encodeURIComponent(tag),body:'Fixture release notes',...extra};
}
export function fixtureReport():ReleaseReport{
 return {checkedAt,sources:SOURCES.map(source=>{
  const stable={tag:'v1.0.0',title:'Fixture stable',publishedAt:'2026-12-09T08:00:00.000Z',prerelease:false,url:'https://github.com/'+source.repo+'/releases/tag/v1.0.0',excerpt:'Fixture stable notes'};
  const preview={tag:'v1.1.0-preview',title:'Fixture preview',publishedAt:'2026-12-10T06:00:00.000Z',prerelease:true,url:'https://github.com/'+source.repo+'/releases/tag/v1.1.0-preview',excerpt:'Fixture preview notes <script>not executable</script>'};
  return {source,latest:{ok:true,value:stable},recent:{ok:true,value:[preview,stable]}};
 })};
}

export function fixtureWithChatGPT(){
 const r=fixtureReport();
 r.chatgpt={ok:true,value:{latestDate:'2026-12-09',notes:[{date:'2026-12-09',title:'Fixture ChatGPT update'}],windowDays:14,truncated:false}};
 return r;
}
