// Nationwide dates in Proclamations 1006, 1189 and 1264.
const published = {
 '01-01':"New Year's Day",'02-17':'Chinese New Year','02-25':'EDSA People Power Revolution Anniversary (special working day)',
 '03-20':'Eid’l Fitr','04-02':'Maundy Thursday','04-03':'Good Friday','04-04':'Black Saturday',
 '04-09':'Araw ng Kagitingan','05-01':'Labor Day','05-27':'Eid’l Adha','06-12':'Independence Day',
 '08-21':'Ninoy Aquino Day','08-31':'National Heroes Day','11-01':"All Saints’ Day",'11-02':"All Souls’ Day",
 '11-30':'Bonifacio Day','12-08':'Feast of the Immaculate Conception of Mary','12-24':'Christmas Eve',
 '12-25':'Christmas Day','12-30':'Rizal Day','12-31':'Last Day of the Year'
};
const years=new Map();
function calendar(year){
 if(years.has(year))return years.get(year);
 let saved={};
 try{saved=JSON.parse(localStorage.getItem('jsched.holidays.'+year))||{}}catch{}
 const base=year==='2026'?Object.fromEntries(Object.entries(published).map(([d,n])=>[year+'-'+d,n])):{};
 const entry={names:{...base,...saved.names},updated:Number(saved.updated)||0,attempt:0,known:year==='2026'||!!saved.updated};
 years.set(year,entry);return entry;
}
export function holiday(date){return calendar(date.slice(0,4)).names[date]||''}
export function calendarKnown(date){return calendar(date.slice(0,4)).known}
export async function refreshHolidays(year){
 const entry=calendar(year),now=Date.now();
 if(now-entry.updated<86400000||now-entry.attempt<300000)return;
 entry.attempt=now;
 try{
  const clientKey=import.meta.env.VITE_PH_HOLIDAYS_CLIENT_KEY;
  const response=await fetch('https://api.pholidays.com/v1/holidays?status=confirmed&year='+year,{headers:clientKey?{'x-api-key':clientKey}:{},signal:AbortSignal.timeout(8000)});
  if(!response.ok)return;
  const {data}=await response.json();if(!Array.isArray(data)||!data.length)return;
  const names={};
  for(const h of data){
   if(h.type==='local'||h.status!=='confirmed'||!h.date?.startsWith(year+'-')||typeof h.name!=='string')continue;
   const label=h.name+(h.type==='special_working'?' (special working day)':'');
   names[h.date]=names[h.date]?names[h.date]+' · '+label:label;
  }
  if(!Object.keys(names).length)return;
  Object.assign(entry.names,names);entry.known=true;entry.updated=now;
  try{localStorage.setItem('jsched.holidays.'+year,JSON.stringify({names,updated:now}))}catch{}
  window.dispatchEvent(new Event('jsched-holidays'));
 }catch{/* Published and previously synced dates remain available offline. */}
}
