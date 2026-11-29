import {dashboard} from './dashboard.js';
import {holiday,refreshHolidays,calendarKnown} from './holidays.js';
import {forecastPanel} from './weather.js';
function dayPhotoControls(card,date){
 const group=document.createElement('div'),picker=document.createElement('input'),choose=document.createElement('button'),restore=document.createElement('button'),status=document.createElement('span');
 group.className='wallpaper-tools';status.setAttribute('role','status');picker.hidden=true;picker.type='file';picker.accept='image/jpeg,image/png,image/webp';choose.type=restore.type='button';choose.textContent='Choose background photo';restore.textContent='Use rotating sky';restore.hidden=true;group.append(choose,restore,picker,status);
 async function photo(action,value){
  const db=await new Promise((ok,fail)=>{const req=indexedDB.open('jsched-wallpapers',1);req.onupgradeneeded=()=>req.result.createObjectStore('days');req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)});
  try{return await new Promise((ok,fail)=>{const tx=db.transaction('days',action==='get'?'readonly':'readwrite'),s=tx.objectStore('days'),req=action==='put'?s.put(value,date):s[action](date);tx.oncomplete=()=>ok(req.result);tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error)})}finally{db.close()}
 }
 function update(blob){if(!card.isConnected)return;if(card.dataset.objectUrl)URL.revokeObjectURL(card.dataset.objectUrl);if(blob){const url=URL.createObjectURL(blob);card.dataset.objectUrl=url;card.style.setProperty('--sky',`url("${url}")`)}else{delete card.dataset.objectUrl;card.style.removeProperty('--sky')}restore.hidden=!blob}
 choose.disabled=true;photo('get').then(update).catch(()=>status.textContent='Could not load saved wallpaper.').finally(()=>choose.disabled=false);
 choose.onclick=()=>picker.click();picker.onchange=async()=>{const file=picker.files[0];picker.value='';if(!file)return;choose.disabled=restore.disabled=true;let url;
 try{if(!picker.accept.split(',').includes(file.type)||file.size>16*1024*1024)throw Error('Choose a JPEG, PNG or WebP under 16 MB.');
 const image=new Image();url=URL.createObjectURL(file);image.src=url;await image.decode();const c=document.createElement('canvas'),s=Math.min(1,1440/Math.max(image.width,image.height));c.width=Math.max(1,Math.round(image.width*s));c.height=Math.max(1,Math.round(image.height*s));c.getContext('2d').drawImage(image,0,0,c.width,c.height);const blob=await new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(Error('Image conversion failed.')),'image/jpeg',.84));await photo('put',blob);update(blob);status.textContent='Background saved for this date.'}
 catch(e){status.textContent=e.message||'Could not save this photo.'}finally{if(url)URL.revokeObjectURL(url);choose.disabled=restore.disabled=false}};
 restore.onclick=async()=>{restore.disabled=choose.disabled=true;try{await photo('delete');update(null);status.textContent='Rotating sky restored.'}catch{status.textContent='Could not restore the background.'}finally{choose.disabled=restore.disabled=false}};return group
}
function photoForDate(date){
 const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
 const block=Math.floor(day/4);
 function hash(n){n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return (n^(n>>>16))>>>0}
 const last=hash(block)%4,previousLast=hash(block-1)%4;
 const remaining=[0,1,2,3].filter(i=>i!==last);
 const starters=remaining.filter(i=>i!==previousLast);
 const first=starters[hash(block+7919)%starters.length];
 const middle=remaining.filter(i=>i!==first);
 if(hash(block+104729)%2)middle.reverse();
 return [first,...middle,last][day-4*block]+1;
}
function updateSummary(line){
 const date=line.dataset.holidaySummary,name=holiday(date);
 line.textContent=name?'Philippine holiday · '+name:calendarKnown(date)?'':'Holiday calendar unavailable for this year.';
 line.hidden=!line.textContent;
}
function details({events,tasks,closures,openEvent,openTasks,reviewHoliday}){
 const el=(tag,cls,text)=>{let n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n};
 function records(date){return {sessions:events().filter(e=>e.date===date).sort((a,b)=>a.start.localeCompare(b.start)),due:tasks().filter(t=>t.due===date),closed:closures()[date]}}
 function count(date){let r=records(date);return r.sessions.length+r.due.length+(r.closed?1:0)}
 function agenda(date){let box=el('section','date-agenda'),{sessions,due,closed}=records(date);box.append(el('h2','',new Date(date+'T12:00:00').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})));
 const line=el('p','holiday-name','');line.dataset.holidaySummary=date;box.append(line);updateSummary(line);
 const classes=sessions.filter(e=>e.type==='Class');
 if(classes.length){
  const review=el('button','holiday-review','Review classes ('+classes.length+')');
  review.dataset.holidayReview=date;review.hidden=!holiday(date);review.onclick=()=>reviewHoliday(date);box.append(review);
 }
 if(closed)box.append(el('p','closure',`Cancelled · ${closed.kind} · ${closed.reason}`));
 for(let [items,isTask] of [[sessions,false],[due,true]])for(let x of items){let b=el('button','agenda-record');b.type='button';b.append(el('span','record-time',isTask?(x.done?'Completed':'Due today'):x.start+'–'+x.end),el('b','',x.title),el('small','',isTask?'Prep checklist':[closed||x.cancelled?'Cancelled':x.type,x.room,x.section].filter(Boolean).join(' · ')));b.onclick=()=>isTask?openTasks():openEvent(x.id);box.append(b)}
 if(!sessions.length&&!due.length&&!closed)box.append(el('p','quiet','No events scheduled for this day.'));return box}
 function card(date){let d=new Date(date+'T12:00:00'),card=el('section','landscape-card sky-'+photoForDate(date));card.append(el('b','postmark',date.slice(0,7).replace('-',' / ')),el('strong','date-number',String(d.getDate())),el('b','weekday',d.toLocaleDateString('en-US',{weekday:'long'})));return card}
 return {count,agenda,card};
}
export function calendarScreen({today,events,state,weekStart,openWeek,openEvent,openNew,selectClasses,openReflection,reviewHoliday}){
 let selected=today;
 const $=s=>document.querySelector(s);
 const at=s=>new Date(s+'T12:00:00');
 const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const label=(d,opts)=>at(d).toLocaleDateString('en-US',opts);
 const mode=()=>location.hash.slice(1)||'year';
 const feed=details({events,tasks:()=>state().tasks,closures:()=>state().closures,openEvent,reviewHoliday,openTasks:()=>navigate('tasks')});
 const root=$('#overview');
 const shift=(s,unit,n)=>{let d=at(s);if(unit==='day')d.setDate(d.getDate()+n);else{const day=d.getDate();d.setDate(1);if(unit==='year')d.setFullYear(d.getFullYear()+n);else d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}return iso(d)};
 function navigate(m){if(m==='planner')openWeek(selected);if(mode()===m)render();else location.hash=m}
 function button(text,fn,name){let b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;if(name)b.setAttribute('aria-label',name);return b}
 function markHoliday(b,date){
 b.dataset.holidayDate=date; b.dataset.dateLabel??=b.getAttribute('aria-label');
 const name=holiday(date);if(!name)return;
 b.classList.add('holiday-date');b.title=name;
 b.setAttribute('aria-label',b.dataset.dateLabel+', '+name);
 }
 function monthGrid(y,m,compact){const start=new Date(y,m,1,12),section=document.createElement('section');section.className='month-block';if(compact){const title=button(start.toLocaleString('en-US',{month:'short'}),()=>{selected=iso(start);navigate('month')},start.toLocaleString('en-US',{month:'long',year:'numeric'}));title.className='month-name';if(today.startsWith(iso(start).slice(0,7)))title.classList.add('current');section.append(title)}
 let g=document.createElement('div');g.className='dates';for(const l of (compact?'SMTWTFS':['SUN','MON','TUE','WED','THU','FRI','SAT'])){let span=document.createElement('span');span.textContent=l;g.append(span)}function spill(day){const d=new Date(y,m,day,12),s=iso(d),b=button(d.getDate(),()=>{selected=s;openWeek(s);render()},label(s,{dateStyle:'full'}));b.className='adjacent';markHoliday(b,s);if(feed.count(s))b.classList.add('planned');return b}
 for(let i=0;i<start.getDay();i++)g.append(compact?document.createElement('i'):spill(i-start.getDay()+1));
 for(let d=1;d<=new Date(y,m+1,0).getDate();d++){const dt=new Date(y,m,d,12),s=iso(dt),count=feed.count(s),closed=state().closures[s];const b=button(d,()=>{selected=s;openWeek(s);render();if(compact)root.querySelector('.date-agenda')?.scrollIntoView({block:'nearest'})},label(s,{dateStyle:'full'})+(closed?', cancelled':'')+`, ${count} events`);markHoliday(b,s);if(s===selected)b.classList.add('picked');if(s===today)b.setAttribute('aria-current','date');if([0,6].includes(dt.getDay()))b.classList.add('weekend');if(count)b.classList.add('planned');if(closed)b.classList.add('closed');g.append(b)}if(!compact){const end=new Date(y,m+1,0,12);for(let n=1;n<=6-end.getDay();n++)g.append(spill(end.getDate()+n))}section.append(g);return section}
 function render(){ refreshHolidays(selected.slice(0,4)); $('#dockDate').textContent=String(Number(selected.slice(-2))); const m=mode(),active=['year','month','day'].includes(m);const previous=root.querySelector('[data-object-url]');if(previous){URL.revokeObjectURL(previous.dataset.objectUrl);delete previous.dataset.objectUrl}root.hidden=!active;document.body.classList.toggle('overview-mode',active);document.querySelectorAll('.dock a').forEach(a=>{if(a.hash==='#'+m)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});$('#handle').textContent='@'+(localStorage.getItem('jsched.handle')||'teacher');$('#pageTitle').textContent={year:selected.slice(0,4),month:selected.slice(0,7).replace('-',' / '),day:label(selected,{weekday:'short',month:'short',day:'numeric'}),tasks:'Prep checklist',planner:selected.slice(0,7).replace('-',' / ')}[m]||'Weekly planner';if(!active)return false;
 root.replaceChildren();let controls=document.createElement('div');controls.className='cal-controls';controls.append(button('‹',()=>{selected=shift(selected,m,-1);render()},'Previous '+m),button('Today',()=>{selected=today;render()}),button('›',()=>{selected=shift(selected,m,1);render()},'Next '+m));root.append(controls);
 let d=at(selected);if(m==='day'){const card=feed.card(selected);controls.prepend(button('Select classes',()=>selectClasses(selected,selected)));root.append(dashboard(selected,events(),state(),openEvent,openReflection),card,dayPhotoControls(card,selected),feed.agenda(selected),forecastPanel(selected,today,card));return true}
 let grid=document.createElement('div');grid.className=m==='year'?'year-grid':'single-month';for(let i=0;i<(m==='year'?12:1);i++)grid.append(monthGrid(d.getFullYear(),m==='year'?i:d.getMonth(),m==='year'));root.append(grid,feed.agenda(selected));return true}

 window.addEventListener('jsched-holidays',()=>{
  root.querySelectorAll('[data-holiday-date]').forEach(b=>markHoliday(b,b.dataset.holidayDate));
  root.querySelectorAll('[data-holiday-summary]').forEach(updateSummary);
  root.querySelectorAll('[data-holiday-review]').forEach(b=>b.hidden=!holiday(b.dataset.holidayReview));
 });
 function refreshTeachingCard(){
  const card=root.querySelector('.teaching');
  if(card && mode()==='day' && !document.hidden && !card.contains(document.activeElement)){
   card.replaceWith(dashboard(selected,events(),state(),openEvent,openReflection));
  }
 }
 setInterval(refreshTeachingCard,60000);
 document.addEventListener('visibilitychange',refreshTeachingCard);
 $('#handle').onclick=()=>{let input=$('#username');input.value=localStorage.getItem('jsched.handle')||'teacher';$('#profileDialog').showModal();input.select()};
 $('#handleForm').onsubmit=e=>{e.preventDefault();let v=$('#username').value.trim().replace(/^@/,'');if(!/^[A-Za-z0-9_]{3,24}$/.test(v)){$('#handleError').textContent='Use 3–24 letters, numbers or underscores.';return}localStorage.setItem('jsched.handle',v);$('#handleError').textContent='';$('#profileDialog').close();render()};
 $('#closeProfile').onclick=()=>$('#profileDialog').close();
 return {render,date:()=>selected,select:s=>{selected=s}};
}

