// Canonical planner fields shared by Windows and mobile. Device settings stay local.
const eventText=['title','type','section','date','start','end','room','notes','materials','caption','seriesId','anchor','afterNote'];
export function snapshot(state,media=false){
 const records={};
 for(const e of state.events){
  const key='events/'+e.id;
  records[key]=media?{photo:e.photo||'',afterPhotos:e.afterPhotos||[]}:Object.fromEntries(eventText.map(k=>[k,e[k]||'']));
  if(!media)records[key].cancelled=!!e.cancelled;
 }
 for(const t of state.library)records['library/'+t.id]=media?{photo:t.photo||''}:Object.fromEntries(['title','type','materials','notes','caption'].map(k=>[k,t[k]||'']));
 if(!media){
  for(const t of state.tasks)records['tasks/'+t.id]={title:t.title,event:t.event||'',due:t.due||'',audience:t.audience||'Teacher only',done:!!t.done};
  for(const [date,c] of Object.entries(state.closures))records['closures/'+date]={kind:c.kind,reason:c.reason};
 }
 return records;
}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function merge(base,left,right,choose){
 const result={};
 for(const key of new Set([...Object.keys(base),...Object.keys(left),...Object.keys(right)])){
  const a=left[key],b=right[key],old=base[key];
  function pick(field,x,y,z){
   if(equal(x,y)||equal(y,z))return x;
   if(equal(x,z))return y;
   return choose(key,field,x,y);
  }
  let row;
  if(!a||!b)row=pick('record',a,b,old);
  else{
   row={};
   for(const field of new Set([...Object.keys(a),...Object.keys(b)]))row[field]=pick(field,a[field],b[field],old?.[field]);
  }
  if(row!==undefined)result[key]=row;
 }
 return result;
}
export function applyRecords(current,records,media){
 const next=structuredClone(current);
 for(const group of ['events','tasks','library']){
  const old=new Map(next[group].map(x=>[x.id,x]));
  if(media){
   if(group!=='tasks')next[group]=next[group].map(x=>({...x,...records[group+'/'+x.id]}));
  }else{
   next[group]=Object.entries(records).filter(([k])=>k.startsWith(group+'/')).map(([k,row])=>{
    const id=k.slice(group.length+1), item={...old.get(id),...row,id};delete item.photoSignature;return item;
   });
  }
 }
 if(!media){
  next.closures=Object.fromEntries(Object.entries(records).filter(([k])=>k.startsWith('closures/')).map(([k,v])=>[k.slice(9),v]));
  const ids=new Set(next.events.map(e=>e.id));for(const t of next.tasks)if(t.event&&!ids.has(t.event))t.event='';
 }
 return next;
}

export function changedRecords(previous,current){
 const keys=new Set();
 for(const media of [false,true]){
  const old=snapshot(previous,media),next=snapshot(current,media);
  for(const key of new Set([...Object.keys(old),...Object.keys(next)]))if(!equal(old[key],next[key]))keys.add(key);
 }
 return [...keys];
}
