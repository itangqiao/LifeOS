import {NextRequest,NextResponse} from 'next/server';
import {cities,type WeatherView} from '@/src/features/home/model/dashboard';
import {checkLocalRequest,readBoundedBody,RequestError} from '@/src/supervisor/web-policy';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function POST(req:NextRequest){
 try{
  checkLocalRequest(req.headers,true);if(req.nextUrl.search)throw new RequestError(400,'不支持查询参数');
  const body=await readBoundedBody(req,128,'application/json');let x:unknown;try{x=JSON.parse(body.toString('utf8'));}catch{throw new RequestError(400,'无效 JSON');}
  if(!x||typeof x!=='object'||Object.keys(x).length!==1||!('city' in x)||typeof x.city!=='string'||!Object.hasOwn(cities,x.city))throw new RequestError(400,'请选择支持的城市');
  const city=x.city,c=cities[city as keyof typeof cities],url=new URL('https://api.open-meteo.com/v1/forecast');
  url.search=new URLSearchParams({latitude:String(c.lat),longitude:String(c.lon),current:'temperature_2m,relative_humidity_2m,weather_code',daily:'temperature_2m_min,temperature_2m_max,precipitation_probability_max',timezone:'auto',forecast_days:'3'}).toString();
  const res=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error('weather unavailable');
  const data=await res.json(),current=data.current,daily=data.daily;
  const num=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
  if(!current||!daily||!num(current.temperature_2m)||!num(current.relative_humidity_2m)||!num(current.weather_code)||typeof current.time!=='string'||!Array.isArray(daily.time)||daily.time.length!==3)throw Error('invalid weather');
  const days:WeatherView['days']=daily.time.map((day:unknown,i:number)=>{const low=daily.temperature_2m_min?.[i],high=daily.temperature_2m_max?.[i],rain=daily.precipitation_probability_max?.[i];if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!num(low)||!num(high)||!num(rain))throw Error('invalid forecast');return {day,low,high,rain};});
  const view:WeatherView={city,temperature:current.temperature_2m,humidity:current.relative_humidity_2m,code:current.weather_code,time:current.time,days};return json(view);
 }catch(e){return e instanceof RequestError?json({error:e.message},e.status):json({error:'天气服务暂不可用'},503);}
}
