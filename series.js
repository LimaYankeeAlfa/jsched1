const dayMs=86400000;
function ordinal(date){return Date.parse(date+'T00:00:00Z')/dayMs}
function shifted(date,days){return new Date((ordinal(date)+days)*dayMs).toISOString().slice(0,10)}
export function members(events,source,scope){
 if(!source.seriesId||scope==='one')return [source];
 return events.filter(e=>e.seriesId===source.seriesId&&(scope==='all'||(e.anchor||e.date)>=(source.anchor||source.date)));
}
export function semesterDates(start,end,weekdays){
 if(!end||end<start||!weekdays.length)throw Error('Choose meeting days and an end date on or after the first date.');
 const dates=[];
 for(let d=start;d<=end;d=shifted(d,1)){
  if(weekdays.includes(new Date(d+'T00:00:00Z').getUTCDay()))dates.push(d);
  if(dates.length>730)throw Error('Choose an end date within two academic years.');
 }
 if(!dates.length)throw Error('No selected weekdays fall in this date range.');
 return dates;
}
export function planEdit(events,closures,source,scope,item,dates){
 const targets=source?members(events,source,scope):[];
 const ids=new Set(targets.map(e=>e.id));
 const changed=events.filter(e=>!ids.has(e.id));
 const seriesId=!source&&dates.length>1?crypto.randomUUID():'';
 const delta=source?ordinal(item.date)-ordinal(source.date):0;
 const rows=source?targets.map(e=>{
  const row={...e,date:shifted(e.date,delta)};
  for(const k of ['title','type','section','start','end','room','notes','materials','caption','photo'])
   if((source[k]||'')!==(item[k]||''))row[k]=item[k];
  if(delta&&row.cancelled)row.cancelled=false;
  return row;
 }):dates.map(date=>({...item,id:crypto.randomUUID(),date,anchor:date,seriesId}));
 for(const row of rows){
  const old=events.find(e=>e.id===row.id);
  if(old?.date!==row.date&&closures[row.date])throw Error('Day cancelled: '+row.date);
  if(old?.date!==row.date&&(old?.afterNote||old?.afterPhotos?.length))throw Error('This meeting has an after-class record on '+old.date+'. Keep its date and create a new meeting to teach it again.');
  const clash=!row.cancelled&&changed.find(e=>!e.cancelled&&e.date===row.date&&e.start<row.end&&row.start<e.end);
  if(clash)throw Error('Overlaps '+clash.title+' on '+row.date+' at '+clash.start+'.');
  changed.push(row);
 }
 return rows;
}
