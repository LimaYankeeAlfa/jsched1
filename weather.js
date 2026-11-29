import {Capacitor,CapacitorHttp} from '@capacitor/core';

// Each teacher may connect their own Google Cloud project for this app session.
let key='';
const cities={Tacloban:[11.244,125.004],Manila:[14.60,120.98],Cebu:[10.32,123.89],Davao:[7.07,125.61]};
export function forecastPanel(date,today){
 const box=document.createElement('section');box.className='date-agenda forecast';
 const title=document.createElement('h2');title.textContent='Weather forecast';box.append(title);
 const message=document.createElement('p');message.setAttribute('role','status');box.append(message);
 const offset=Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
 if(offset<0||offset>=10){message.textContent='Daily forecasts cover today and the next nine days.';return box}
 const form=document.createElement('form');
 form.innerHTML='<label>Forecast location<select name="city"></select></label><label class="weather-key">Google Weather API key<input type="password" name="token" autocomplete="off" spellcheck="false" placeholder="Key for this session"></label><button class="primary">Check forecast</button>';
 const {city,token}=form.elements;
 for(const name of Object.keys(cities))city.add(new Option(name,name));
 city.value=localStorage.getItem('jsched.weather.city')||'Tacloban';
 if(!cities[city.value])city.value='Tacloban';
 const keyLabel=token.closest('label');keyLabel.hidden=!!key;
 token.required=!key;box.append(form);
 message.textContent=key?'Check the forecast for '+date+'.':'Connect a Google Cloud key with the Weather API enabled. The key stays in memory until JSCHED closes.';
 const attribution=document.createElement('small');box.append(attribution);
 city.onchange=()=>{localStorage.setItem('jsched.weather.city',city.value);message.textContent='Check the forecast for '+date+'.';attribution.textContent=''};
 form.onsubmit=async event=>{
  event.preventDefault();
  if(!key)key=token.value.trim();token.value='';
  if(!key){message.textContent='Enter your Google Weather API key.';return}
  token.required=false;keyLabel.hidden=true;
  const button=form.querySelector('button');button.disabled=city.disabled=true;
  const [lat,lon]=cities[city.value],url=new URL('https://weather.googleapis.com/v1/forecast/days:lookup');
  url.search=new URLSearchParams({'location.latitude':lat,'location.longitude':lon,days:offset+1,pageSize:offset+1,unitsSystem:'METRIC',languageCode:'en'});
  const headers={'X-Goog-Api-Key':key};message.textContent='Checking '+city.value+'…';attribution.textContent='';
  try{
   let data,status;
   if(Capacitor.isNativePlatform()){
    const res=await CapacitorHttp.get({url:url.href,headers,connectTimeout:8000,readTimeout:10000});
    status=res.status;data=res.data;
   }else{
    const res=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
    status=res.status;if(res.ok)data=await res.json();
   }
   if([400,401,403].includes(status)){key='';token.required=true;keyLabel.hidden=false;throw Error('Check the key, its restrictions, and whether billing and Weather API are enabled.')}
   if(status===429)throw Error('Google Weather quota reached. Try again later.');
   if(status!==200)throw Error('Google Weather is unavailable. Try again later.');
   const day=data.forecastDays?.find(d=>{const v=d.displayDate;return v&&[v.year,String(v.month).padStart(2,'0'),String(v.day).padStart(2,'0')].join('-')===date});
   if(!day){message.textContent='Google has no forecast for this date and location.';return}
   const part=day.daytimeForecast||day.nighttimeForecast, info=[part?.weatherCondition?.description?.text];
   for(const [label,t] of [['High',day.maxTemperature],['Low',day.minTemperature]])if(Number.isFinite(t?.degrees))info.push(label+' '+Math.round(t.degrees)+' °C');
   const rain=part?.precipitation?.probability?.percent;if(Number.isFinite(rain))info.push(rain+'% precipitation');
   message.textContent=city.value+' · '+date+' · '+(info.filter(Boolean).join(' · ')||'Forecast details unavailable');
   attribution.textContent='Google Maps · Source: Includes weather data from Google.';
  }catch(error){message.textContent=error.message?.startsWith('Check the key')||error.message?.startsWith('Google Weather')?error.message:'Could not reach Google Weather. Check your connection and retry.'}
  finally{button.disabled=city.disabled=false}
 };
 return box;
}
