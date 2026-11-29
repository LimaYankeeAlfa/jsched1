export function dashboard(date,events,state,openEvent,openReflection){
 const box=document.createElement('section');box.className='date-agenda teaching';
 const rows=events.filter(e=>e.type==='Class'&&e.date===date&&!e.cancelled&&!state.closures[date]).sort((a,b)=>a.start.localeCompare(b.start));
 const now=Date.now(),at=time=>Date.parse(date+'T'+time+':00+08:00');
 const next=rows.find(e=>at(e.end)>now),heading=document.createElement('h2');
 heading.textContent=next?(at(next.start)<=now?'Class in progress':'Next class'):'Classes for the day';box.append(heading);
 if(next){
  const b=document.createElement('button');b.textContent=next.title+' · '+next.start+'–'+next.end;b.onclick=()=>openEvent(next.id);box.append(b);
  const meta=document.createElement('p');meta.textContent=[next.section,next.room].filter(Boolean).join(' · ');if(meta.textContent)box.append(meta);
  const list=document.createElement('ul');
  for(const t of state.tasks.filter(t=>t.event===next.id&&!t.done)){
   const li=document.createElement('li');li.textContent=t.title;list.append(li);
  }
  if(list.children.length){const h=document.createElement('strong');h.textContent='Prep still to do';box.append(h,list)}
 }else{const p=document.createElement('p');p.textContent=rows.length?'All classes have ended.':'No active classes scheduled.';box.append(p)}
 for(const e of rows.filter(e=>at(e.end)<=now)){
  const b=document.createElement('button');b.textContent=(e.afterNote||e.afterPhotos?.length?'View after-class notes':'Add after-class notes')+' · '+e.title+' ('+e.start+')';b.onclick=()=>openReflection(e.id);box.append(b);
 }
 return box;
}
