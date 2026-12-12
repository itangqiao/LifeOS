export const cities={shenzhen:{name:'深圳',lat:22.54,lon:114.06},guangzhou:{name:'广州',lat:23.13,lon:113.26},chongqing:{name:'重庆',lat:29.56,lon:106.55},luzhou:{name:'泸州',lat:28.87,lon:105.44},beijing:{name:'北京',lat:39.90,lon:116.41},shanghai:{name:'上海',lat:31.23,lon:121.47},singapore:{name:'新加坡',lat:1.35,lon:103.82}} as const;
export type WeatherView={city:string;temperature:number;humidity:number;code:number;time:string;days:{day:string;low:number;high:number;rain:number}[]};
export type DashboardData={tasks:{id:string;text:string;day:string;done:boolean}[];goals:{id:string;text:string;date:string}[];links:{id:string;name:string;url:string}[];note:string;city:string};
export const emptyDashboard:DashboardData={tasks:[],goals:[],links:[],note:'',city:''};
const dayMs=86400000;
export function beijingDate(now:Date){return new Date(now.getTime()+8*3600000);}
function dateValue(v:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:null;}
export function daysUntil(date:string,now:Date){const n=dateValue(date),today=dateValue(beijingDate(now).toISOString().slice(0,10));return n===null||today===null?null:(n-today)/dayMs;}
export function timeProgress(now:Date){const d=beijingDate(now),y=d.getUTCFullYear(),m=d.getUTCMonth(),day=d.getUTCDate(),start=Date.UTC(y,m,day),week=start-((d.getUTCDay()+6)%7)*dayMs;return [['今年',Date.UTC(y,0,1),Date.UTC(y+1,0,1)],['本月',Date.UTC(y,m,1),Date.UTC(y,m+1,1)],['本周',week,week+7*dayMs],['今天',start,start+dayMs]].map(([label,a,b])=>({label:String(label),percent:(d.getTime()-Number(a))/(Number(b)-Number(a))*100}));}
export function safeBookmark(raw:string){try{const u=new URL(raw.trim());return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.href.length<=2048?u.href:null;}catch{return null;}}
const str=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max;
export function readDashboard(raw:unknown):DashboardData{
 const x=raw as DashboardData;
 if(!x||!Array.isArray(x.tasks)||x.tasks.length>100||!Array.isArray(x.goals)||x.goals.length>50||!Array.isArray(x.links)||x.links.length>50||!str(x.note,4000)||!str(x.city,40)||(x.city!==''&&!Object.hasOwn(cities,x.city)))throw Error('invalid dashboard');
 if(!x.tasks.every(t=>t&&str(t.id,64)&&str(t.text,120)&&typeof t.done==='boolean'&&str(t.day,10)&&dateValue(t.day)!==null)||!x.goals.every(g=>g&&str(g.id,64)&&str(g.text,80)&&str(g.date,10)&&dateValue(g.date)!==null)||!x.links.every(l=>l&&str(l.id,64)&&str(l.name,80)&&str(l.url,2048)&&safeBookmark(l.url)===l.url))throw Error('invalid dashboard records');
 return x;
}
