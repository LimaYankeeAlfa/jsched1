import {CapacitorHttp} from '@capacitor/core';
import {native,weatherCache} from './native.js';
const cities={Tacloban:[11.244,125.004],Manila:[14.60,120.98],Cebu:[10.32,123.89],Davao:[7.07,125.61]};
const pending=new Map();
const fields=['temperature_2m_max','temperature_2m_min','precipitation_probability_max'];
async function download(city){
 const [latitude,longitude]=cities[city];
 const url='https://api.open-meteo.com/v1/forecast?'+new URLSearchParams({latitude,longitude,timezone:'Asia/Manila',daily:fields.join(','),forecast_days:7});
 let daily;
 if(native){
  const res=await CapacitorHttp.get({url,connectTimeout:8000,readTimeout:10000});
  if(res.status===200)daily=res.data.daily;
 }else{
  const res=await fetch(url,{signal:AbortSignal.timeout(10000)});
  if(res.ok)daily=(await res.json()).daily;
 }
 if(!Array.isArray(daily?.time)||!fields.every(k=>Array.isArray(daily[k])&&daily[k].length===daily.time.length))throw Error('Incomplete forecast');
 const payload={daily,updated:Date.now()};
 try{await weatherCache(city,payload)}catch{}
 return payload;
}
export function forecastPanel(date,today,card){
 const box=document.createElement('section');box.className='date-agenda forecast';
 box.innerHTML='<h2>Weather forecast</h2><label>Campus city<select></select></label><p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather by Open-Meteo</a> · <a href="https://pagasa.dost.gov.ph/weather/weather-outlook-selected-philippine-cities" target="_blank" rel="noopener">PAGASA outlook</a></p>';
 const overlay=document.createElement('section');
 overlay.className='photo-forecast';
 overlay.setAttribute('aria-label','Daily forecast');
 overlay.innerHTML='<strong></strong><p role="status"></p><small></small><a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>';
 card.append(overlay);
 const select=box.querySelector('select'),message=overlay.querySelector('p'),stamp=overlay.querySelector('small');
 for(const city of Object.keys(cities))select.add(new Option(city,city));
 const saved=localStorage.getItem('jsched.weather.city');select.value=cities[saved]?saved:'Tacloban';
 async function show(){
  const city=select.value;stamp.textContent='';overlay.querySelector('strong').textContent=city+' forecast';
  const days=(Date.parse(date)-Date.parse(today))/86400000;
  if(days<0||days>6){message.textContent='Forecasts cover today and the next six days.';return}
  message.textContent='Loading forecast…';
  let cache=await weatherCache(city).catch(()=>null),offline=!navigator.onLine;
  if(!offline&&(!cache||Date.now()-cache.updated>3600000||!cache.daily.time.includes(date))){
   try{
    if(!pending.has(city))pending.set(city,download(city).finally(()=>pending.delete(city)));
    cache=await pending.get(city);
   }catch{offline=true}
  }
  if(select.value!==city)return;
  const i=cache?.daily.time.indexOf(date)??-1;
  if(i<0){message.textContent='Forecast unavailable for this date.';return}
  const readings=fields.map(k=>cache.daily[k][i]);
  message.textContent=[Number.isFinite(readings[0])?'High '+Math.round(readings[0])+' °C':'',Number.isFinite(readings[1])?'Low '+Math.round(readings[1])+' °C':'',Number.isFinite(readings[2])?'Peak rain chance '+readings[2]+'%':''].filter(Boolean).join(' · ')||'Forecast details unavailable.';
  stamp.textContent=(offline?'Saved forecast · ':'')+'Updated '+new Date(cache.updated).toLocaleString('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'short'})+' Manila time';
 }
 select.onchange=()=>{localStorage.setItem('jsched.weather.city',select.value);show()};show();return box;
}
