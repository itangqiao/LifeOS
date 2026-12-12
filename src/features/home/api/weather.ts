import type {WeatherView} from '../model/dashboard';

export async function requestHomeWeather(city:string,signal:AbortSignal):Promise<WeatherView>{
 const response=await fetch('/api/home-weather',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({city}),signal});
 if(!response.ok)throw Error();
 return response.json() as Promise<WeatherView>;
}
