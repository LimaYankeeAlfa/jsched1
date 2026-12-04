import {members,semesterDates,planEdit} from './series.js';
import {setupBackup} from './backup.js';
import {holiday,refreshHolidays} from './holidays.js';
import {calendarScreen} from './calendar.js';
import {changedRecords} from './sync-model.js';
import {setupSync} from './sync.js';
import {windowsAlarms,lead} from './reminder-ui.js';
import {alarmPlan} from './model.js';
import {desktop,desktopCommand,native,openPlanner,writePlanner,photoUrl,savePhoto,requestReminders,syncAlarms} from './native.js';
(async function jsched(){
const $=q=>document.querySelector(q), form=$('#form'),dialog=$('#dialog'),panel=$('#workspace');
const asDate=str=>new Date(str+'T12:00:00'),key=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,plus=(s,n)=>{let d=asDate(s);d.setDate(d.getDate()+n);return key(d)},monday=s=>plus(s,-(asDate(s).getDay()+6)%7),dateLabel=(s,options)=>asDate(s).toLocaleDateString('en-US',options);
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),initial=monday([0,6].includes(asDate(today).getDay())?plus(today,2):today);
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3)),fmt=s=>{let [h,m]=s.split(':');return (+h%12||12)+':'+m+(+h<12?' AM':' PM')};
let week=initial,view='Week',editing=null;
const templates=[[0,8,'Database Systems','Class','Lab 2'],[0,10,'Lesson planning','Preparation','Faculty room'],[0,13,'Web Development','Class','Room 204'],[1,9,'Data Structures','Class','Room 201'],[1,11,'Grade lab reports','Preparation','Faculty room'],[1,14,'Faculty meeting','Meeting','Conference room'],[2,8,'Database Systems','Class','Lab 2'],[2,10,'Assessment prep','Preparation','Faculty room'],[2,13,'Web Development','Class','Room 204'],[3,9,'Data Structures','Class','Room 201'],[3,13,'Student consultation','Meeting','Faculty room'],[4,8,'Database Systems','Class','Lab 2'],[4,10,'Weekly review','Preparation','Faculty room']];
let events=JSON.parse(localStorage.getItem('periodplan.events')||'null')??templates.map(([day,h,title,type,room],i)=>({id:'sample'+i,title,type,room,date:plus(initial,day),start:String(h).padStart(2,'0')+':00',end:String(h+1).padStart(2,'0')+':00',notes:''}));
let tasks=JSON.parse(localStorage.getItem('periodplan.tasks')||'null')??['Prepare SQL practice dataset','Review lab reports','Print consultation schedule'].map((title,i)=>({id:'prep'+i,title,done:false}));
const loaded=await openPlanner();
let state=loaded||{events,tasks,closures:{},library:[],sent:{},alerts:false};
events=state.events;tasks=state.tasks;
let durable=structuredClone(state);
if(!loaded) await writePlanner(state);
const calendar=calendarScreen({today,events:()=>events,state:()=>state,weekStart:()=>week,openWeek:s=>{week=plus(s,-asDate(s).getDay())},openEvent:editor,selectClasses,openReflection,reviewHoliday});
function render(){
if(calendar.render())return;
week=plus(calendar.date(),-asDate(calendar.date()).getDay());
let checklist=location.hash==='#tasks';document.querySelectorAll('.top nav a').forEach(a=>a.classList.toggle('on',a.hash===(checklist?'#tasks':'#planner')));
let list=events.filter(e=>e.date>=week&&e.date<=plus(week,6)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
refreshHolidays(week.slice(0,4));refreshHolidays(plus(week,6).slice(0,4));
showClosures();
let active=list.filter(e=>!state.closures[e.date]&&!e.cancelled);
$('#metrics').innerHTML=[['Class','▤','Classes this week',active.filter(e=>e.type==='Class').length],['Preparation','◷','Preparation time',+(active.filter(e=>e.type==='Preparation').reduce((v,e)=>v+minutes(e.end)-minutes(e.start),0)/60).toFixed(1)+' h'],['Meeting','◎','Scheduled meetings',active.filter(e=>e.type==='Meeting').length]].map(([t,ic,label,value])=>`<div class="metric ${t}"><i aria-hidden="true">${ic}</i><div><small>${label}</small><strong>${value}</strong></div></div>`).join('');
if(checklist){taskScreen();return}
let days=7,start=Math.min(8,...list.map(e=>Math.floor(minutes(e.start)/60))),end=Math.max(15,...list.map(e=>Math.ceil(minutes(e.end)/60))),dates=Array.from({length:days},(_,i)=>plus(week,i));
panel.innerHTML=`<div class="toolbar"><div class="switch"><h2>${dateLabel(week,{month:'short',day:'numeric'})} – ${dateLabel(dates.at(-1),{month:'short',day:'numeric',year:'numeric'})}</h2></div><div class="switch"><button data-shift="-1" aria-label="Previous week">‹</button><button data-reset>This week</button><button data-shift="1" aria-label="Next week">›</button></div><div class="switch actions"><button data-select-classes>Select classes</button>${['Week','Agenda'].map(v=>`<button data-view="${v}" aria-pressed="${view===v}" class="${view===v?'active':''}">${v}</button>`).join('')}</div></div><div class="legend">${['Class','Preparation','Meeting'].map(t=>`<span class="${t}">${t}</span>`).join('')}</div>`+(view==='Agenda'?`<div class="list">${list.map(e=>`<div class="item"><span class="pill ${e.type}">${e.type}</span><div><b>${escape(e.title)}${(state.closures[e.date]||e.cancelled)?' · Cancelled':''}</b><small>${dateLabel(e.date,{weekday:'short',day:'numeric',month:'short'})} · ${fmt(e.start)} – ${fmt(e.end)} · ${escape(e.room)}</small></div><button data-id="${e.id}">Edit</button></div>`).join('')||'<p>No events scheduled this week.</p>'}</div>`:`<div class="scroll"><div class="calendar" style="grid-template-columns:65px repeat(${days},minmax(0,1fr));--height:${(end-start)*64}px"><div class="timezone">GMT+8</div>${dates.map(d=>`<button class="dayhead ${d===calendar.date()?'picked':''}" data-day="${d}">${dateLabel(d,{weekday:'short'})}<b>${asDate(d).getDate()}</b></button>`).join('')}<div class="all-label">All day</div>${dates.map(d=>`<div class="all-cell">${holiday(d)?`<button class="holiday-name" data-day="${d}">${escape(holiday(d))}</button>`:''}${state.closures[d]?`<button data-day="${d}">Cancelled</button>`:''}${tasks.filter(t=>t.due===d).map(t=>`<button data-day="${d}">${escape(t.title)}</button>`).join('')}</div>`).join('')}<div class="axis">${Array.from({length:end-start},(_,i)=>`<div class="hour" style="top:${i*64+4}px">${(start+i)%12||12} ${(start+i)<12?'AM':'PM'}</div>`).join('')}</div>${dates.map(d=>`<div class="lane">${list.filter(e=>e.date===d).map(e=>`<button class="event ${e.type} ${(state.closures[e.date]||e.cancelled)?'offday':''}" data-id="${e.id}" style="top:${(minutes(e.start)/60-start)*64+2}px;height:${Math.max(12,(minutes(e.end)-minutes(e.start))*64/60-4)}px"><small>${fmt(e.start)}</small><b>${escape(e.title)}</b><em>${(state.closures[e.date]||e.cancelled)?'Cancelled':escape(e.room)}</em></button>`).join('')}</div>`).join('')}</div></div>`)
}
async function saveTasks(){if(await commit())render()}
async function saveEvents(){if(await commit())dialog.close();render()}
function editor(id){editing=id||null;let e=events.find(x=>x.id===id)||{title:'',room:'',type:'Class',date:calendar.date(),start:'09:00',end:'10:00',notes:''};form.reset();setupLesson(e);for(let k of ['title','room','type','date','start','end','notes'])form.elements[k].value=e[k]??'';$('#formTitle').textContent=id?'Edit event':'Add event';$('#del').hidden=!id;$('#reflection').hidden=!id;$('#repeatLabel').hidden=!!id;$('#scopeLabel').hidden=!e.seriesId;$('#scope').value='one';$('#repeatOptions').hidden=true;$('#until').value=plus(e.date,21);$('#repeatOptions input[value="'+asDate(e.date).getDay()+'"]').checked=true;$('#error').textContent='';dialog.showModal();form.elements.title.focus()}
$('#new').onclick=()=>editor();$('#close').onclick=()=>dialog.close();$('#recurring').onchange=()=>{$('#repeatOptions').hidden=!$('#recurring').checked};
function previewDates(title,rows,apply){
 tool(title,'<p>'+rows.length+' scheduled meeting(s)</p><ul class="preview-dates"></ul><button class="primary" id="applyDates">Confirm</button>');
 for(const row of [...rows].sort((a,b)=>a.date.localeCompare(b.date))){
  const li=document.createElement('li'),old=events.find(e=>e.id===row.id);
  li.textContent=(old&&old.date!==row.date?old.date+' → ':'')+row.date+' · '+fmt(row.start)+' · '+row.title;
  body.querySelector('ul').append(li);
 }
 $('#applyDates').onclick=async()=>{toolsDialog.close();await apply()};
}
$('#del').onclick=()=>{
 const rows=members(events,events.find(e=>e.id===editing),$('#scope').value);
 previewDates('Delete classes and their notes?',rows,async()=>{
  const ids=new Set(rows.map(e=>e.id));tasks=tasks.map(t=>ids.has(t.event)?{...t,event:''}:t);
  events=events.filter(e=>!ids.has(e.id));await saveEvents();
 });
};
form.onsubmit=e=>{
 e.preventDefault();
 const item=Object.fromEntries(new FormData(form));item.photo=imageData;item.title=item.title.trim();
 try{
  if(!item.title||item.start>=item.end)throw Error('Enter a name and an end time after the start.');
  const source=events.find(e=>e.id===editing),repeat=!source&&$('#recurring').checked;
  const weekdays=[...document.querySelectorAll('.weekday-options input:checked')].map(c=>Number(c.value));
  const dates=repeat?semesterDates(item.date,$('#until').value,weekdays):[item.date];
  const rows=planEdit(events,state.closures,source,$('#scope').value,item,dates);
  const apply=async()=>{
   const ids=new Set(rows.map(r=>r.id));events=events.filter(e=>!ids.has(e.id)).concat(rows);
   calendar.select(rows[0].date);week=monday(rows[0].date);await saveEvents();
  };
  if(repeat||source?.seriesId)previewDates('Review schedule changes',rows,apply);else apply();
 }catch(error){$('#error').textContent=error.message}
};
panel.onclick=e=>{let b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-select-classes')){selectClasses(week,plus(week,6));return}if(b.dataset.day){calendar.select(b.dataset.day);location.hash='day';return}if(b.dataset.id)editor(b.dataset.id);if(b.dataset.shift){calendar.select(plus(calendar.date(),7*Number(b.dataset.shift)));render()}if(b.hasAttribute('data-reset')){calendar.select(today);render()}if(b.dataset.view){view=b.dataset.view;render()}};
let imageData='',imageVersion=0;
const toolsDialog=$('#tools'),body=$('#toolBody');
function message(s){$('#notice').hidden=false;$('#notice').textContent=s}
async function commit(syncWrite=false){
  state.events=events;state.tasks=tasks;
  if(!syncWrite)state.syncPending=[...new Set([...(durable.syncPending||[]),...changedRecords(durable,state)])];
  const snapshot=structuredClone(state);
  document.body.inert=true;
  try{await writePlanner(snapshot);durable=snapshot}
  catch(error){state=structuredClone(durable);events=state.events;tasks=state.tasks;render();alert('Could not save changes: '+error.message);return false}
  finally{document.body.inert=false}
  await reconcile();
  if(!syncWrite&&state.syncPending?.length)window.dispatchEvent(new Event('jsched-local-edit'));
  return true;
}
let alarmQueue=Promise.resolve();
function reconcile(){if(!native&&!desktop)return Promise.resolve();const copy=structuredClone(durable);alarmQueue=alarmQueue.then(()=>desktop?windowsAlarms(alarmPlan(copy,Date.now(),lead())):syncAlarms(copy,lead())).catch(error=>message('Planner saved. Reminder update needs attention: '+error.message));return alarmQueue}
function tool(title,markup){$('#toolTitle').textContent=title;body.innerHTML=markup;if(!toolsDialog.open)toolsDialog.showModal()}
$('#dismiss').onclick=()=>toolsDialog.close();
function selectClasses(start,end){
  const choices=events.filter(e=>e.type==='Class' && e.date>=start && e.date<=end)
    .sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  tool('Select classes', '<p>'+escape(start===end?start:start+' – '+end)+'</p>');
  if(!choices.length){body.insertAdjacentHTML('beforeend','<p>No classes scheduled here.</p>');return}
  body.insertAdjacentHTML('beforeend','<label class="class-choice"><input type="checkbox" id="selectAll">Select all classes</label><div id="classChoices"></div><button id="bulkDelete" disabled>Delete selected</button>');
  const selected=new Set(), all=$('#selectAll'), remove=$('#bulkDelete'), list=$('#classChoices');
  for(const c of choices){
    const row=document.createElement('label'), check=document.createElement('input');
    row.className='class-choice';check.type='checkbox';check.value=c.id;
    row.append(check,document.createTextNode(c.date+' · '+fmt(c.start)+' · '+c.title+(c.section?' · '+c.section:'')));
    list.append(row);
  }
  function update(){
    selected.clear();
    for(const check of list.querySelectorAll('input:checked'))selected.add(check.value);
    all.checked=selected.size===choices.length;all.indeterminate=selected.size>0&&!all.checked;
    remove.disabled=!selected.size;remove.textContent='Delete selected ('+selected.size+')';
  }
  all.onchange=()=>{for(const check of list.querySelectorAll('input'))check.checked=all.checked;update()};
  list.onchange=update;
  remove.onclick=async()=>{
    if(!selected.size || !confirm('Delete '+selected.size+' selected class schedule(s), including their lesson content and after-class notes and photos? Linked prep tasks will be kept.'))return;
    remove.disabled=true;
    events=events.filter(e=>!selected.has(e.id));
    tasks=tasks.map(t=>selected.has(t.event)?{...t,event:''}:t);
    if(await commit()){toolsDialog.close();render()}else update();
  };
}
$('#reflection').onclick=()=>openReflection(editing);
function openReflection(id){
  const event=events.find(e=>e.id===id);
  if(!event)return;
  tool('After-class notes','<p id="reflectionClass"></p><form id="reflectionForm"><label>Notes<textarea id="afterNote" rows="4"></textarea></label><label>Add photos<input id="afterFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><div id="afterGallery"></div><p role="status" id="afterStatus"></p><button class="primary">Save after-class notes</button></form>');
  $('#reflectionClass').textContent=event.title+' · '+event.date;
  const f=$('#reflectionForm'), note=$('#afterNote'), picker=$('#afterFiles'), status=$('#afterStatus'), gallery=$('#afterGallery'), save=f.querySelector('button.primary');
  note.value=event.afterNote||'';
  let photos=[...(event.afterPhotos||[])];
  function draw(){
    gallery.replaceChildren();
    photos.forEach((src,index)=>{
      const row=document.createElement('div'), img=new Image(), remove=document.createElement('button');
      img.src=src;img.alt='After-class photo '+(index+1);remove.type='button';remove.textContent='Remove photo '+(index+1);
      remove.onclick=()=>{photos.splice(index,1);draw()};row.append(img,remove);gallery.append(row);
    });
  }
  draw();
  picker.onchange=async()=>{
    const files=[...picker.files];save.disabled=picker.disabled=true;status.textContent='Preparing photos…';
    try{
      const added=[];
      for(const file of files){
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Choose JPEG, PNG or WebP photos up to 12 MB each.');
        const url=URL.createObjectURL(file), img=new Image();
        try{
          img.src=url;await img.decode();
          const ratio=Math.min(1,960/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);added.push(canvas.toDataURL('image/webp',.72));
        }finally{URL.revokeObjectURL(url)}
      }
      photos.push(...added);draw();status.textContent='';
    }catch(error){status.textContent=error.message}
    finally{picker.value='';save.disabled=picker.disabled=false}
  };
  f.onsubmit=async e=>{
    e.preventDefault();if(save.disabled)return;
    const current=events.find(item=>item.id===id);if(!current)return;
    save.disabled=true;current.afterNote=note.value.trim();current.afterPhotos=photos.slice();
    if(await commit()){toolsDialog.close();message('After-class notes saved.')}save.disabled=false;
  };
};
function showClosures(){let days=Object.entries(state.closures).filter(([d])=>d>=week&&d<=plus(week,6)).sort();$('#cancelled').innerHTML=days.map(([d,c])=>`<p class="closure"><b>${escape(d)} · Cancelled (${escape(c.kind)})</b> ${escape(c.reason)} <button data-restore="${d}">Restore day</button></p>`).join('')}
$('#cancelled').onclick=async e=>{let d=e.target.dataset.restore;if(d){delete state.closures[d];if(!await commit())return;render();message('Day restored. Its scheduled meetings are active again.')}};
$('#days').onclick=()=>{tool('Day status',`<form id="dayForm"><label>Date<input type="date" name="date" value="${calendar.date()}" required></label><label>Cancellation type<select name="kind"><option>Forced</option><option>Unforced</option></select></label><label>Reason<textarea name="reason" required maxlength="240" placeholder="e.g. Campus closure or personal leave"></textarea></label><p>Sessions stay on the timetable for review. Cancelled days are excluded from totals and reminders.</p><button class="primary">Mark day cancelled</button></form>`);$('#dayForm').onsubmit=async e=>{e.preventDefault();let v=Object.fromEntries(new FormData(e.target));if(!v.reason.trim())return;state.closures[v.date]={kind:v.kind,reason:v.reason.trim()};calendar.select(v.date);week=monday(v.date);location.hash='planner';if(!await commit())return;toolsDialog.close();render();message('Day cancelled. Open a class to move its lesson content.')}};
function reviewHoliday(date){
 const classes=events.filter(e=>e.date===date&&e.type==='Class');
 tool(holiday(date)||'Review classes','');
 for(const cl of classes){
  const row=document.createElement('section'),name=document.createElement('h3');
  name.textContent=cl.title+' · '+fmt(cl.start)+(cl.cancelled?' · Cancelled':'');
  row.append(name);
  for(const action of ['Keep class','Cancel class','Reschedule']){
   const b=document.createElement('button');b.textContent=action;b.type='button';row.append(b);
   b.onclick=async()=>{
    if(action==='Reschedule'){toolsDialog.close();editor(cl.id);form.elements.date.focus();return}
    if(action==='Keep class'&&state.closures[date]){alert('Restore this cancelled day in Week before keeping a class on it.');return}
    if(action==='Keep class'&&events.some(e=>e.id!==cl.id&&!e.cancelled&&e.date===date&&e.start<cl.end&&cl.start<e.end)){alert('Another class uses this time. Choose Reschedule.');return}
    cl.cancelled=action==='Cancel class';
    if(await commit()){render();reviewHoliday(date)}
   };
  }
  body.append(row);
 }
}
function taskScreen(){let classes=events.filter(e=>e.type==='Class').sort((a,b)=>a.date.localeCompare(b.date));panel.innerHTML=`<div class="toolbar"><h2>Tasks & deadlines</h2><button id="studentPreview">Student deadline preview</button><span>${tasks.filter(t=>t.done).length} of ${tasks.length} complete</span></div><form class="taskgrid"><label>Task<input required maxlength="120" name="title"></label><label>Class meeting<select name="event"><option value="">General task</option>${classes.map(e=>`<option value="${e.id}">${escape(e.title)} · ${escape(e.section||'')} ${e.date} ${e.start}</option>`).join('')}</select></label><label>Due date<input type="date" name="due"></label><label>Audience<select name="audience"><option>Teacher only</option><option>Student-facing</option></select></label><button class="primary">Add task</button></form><div class="list">${tasks.map(t=>{let cl=events.find(e=>e.id===t.event);return `<label class="item ${t.done?'done':''}"><input type="checkbox" data-task="${t.id}" ${t.done?'checked':''}><span>${escape(t.title)}<small>${escape(t.audience||'Teacher only')}${cl?' · '+escape(cl.title)+' · '+cl.date:''}${t.due?' · Due '+t.due:''}</small></span></label>`}).join('')}</div>`;$('#studentPreview').onclick=()=>{let visible=tasks.filter(t=>t.audience==='Student-facing');tool('Student-facing deadlines',visible.length?visible.map(t=>`<p><b>${escape(t.title)}</b> · ${escape(t.due||'No due date')}<br>${escape(events.find(e=>e.id===t.event)?.title||'General task')}</p>`).join(''):'<p>No student-facing deadlines.</p>')};$('.taskgrid').onsubmit=e=>{e.preventDefault();let t=Object.fromEntries(new FormData(e.target));t.title=t.title.trim();if(t.title){tasks.push({...t,id:crypto.randomUUID(),done:false});saveTasks()}}}
function preview(){let p=$('#preview');p.replaceChildren();if(imageData){let im=new Image();photoUrl(imageData).then(url=>im.src=url).catch(()=>im.alt="Image unavailable");im.alt=form.elements.caption.value||'Lesson attachment';p.append(im);let b=document.createElement('button');b.type='button';b.textContent='Remove image';b.onclick=()=>{imageVersion++;imageData='';$('#photo').value='';form.querySelector('.primary').disabled=false;preview()};p.append(b)}}
$('#photo').onchange=async e=>{let file=e.target.files[0];if(!file)return;let version=++imageVersion,save=form.querySelector('.primary');save.disabled=true;try{if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error();let im=await createImageBitmap(file),ratio=Math.min(1,960/Math.max(im.width,im.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(im.width*ratio));canvas.height=Math.max(1,Math.round(im.height*ratio));canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);im.close();if(version===imageVersion){const path=await savePhoto(canvas.toDataURL('image/webp',.72));if(version===imageVersion){imageData=path;preview()}}}catch{if(version===imageVersion)$('#error').textContent='Choose a JPEG, PNG or WebP image under 12 MB.'}finally{if(version===imageVersion)save.disabled=false}};
function templateOptions(){$('#library').innerHTML='<option value="">Choose a saved template</option>'+state.library.map(t=>`<option value="${t.id}">${escape(t.title)}</option>`).join('')}
function setupLesson(e){imageVersion++;form.querySelector('.primary').disabled=false;imageData=e.photo||'';form.elements.materials.value=e.materials||'';form.elements.caption.value=e.caption||'';form.elements.section.value=e.section||'';templateOptions();preview();$('#move').hidden=!editing||e.type!=='Class';let related=tasks.filter(t=>t.event===e.id);$('#related').innerHTML=related.length?'<b>Linked tasks</b>'+related.map(t=>`<p>${t.done?'✓ ':''}${escape(t.title)} · ${escape(t.audience||'Teacher only')}${t.due?' · '+t.due:''}</p>`).join(''):''}
$('#template').onclick=async()=>{let f=form.elements,title=f.title.value.trim();if(!title){$('#error').textContent='Give this lesson a name first.';return}state.library.push({id:crypto.randomUUID(),title,type:f.type.value,notes:f.notes.value,materials:f.materials.value,caption:f.caption.value,photo:imageData});if(await commit()){templateOptions();$('#error').textContent='Template saved. Apply it to another meeting from the template menu.'}};
$('#library').onchange=e=>{let t=state.library.find(t=>t.id===e.target.value);if(t){for(let k of ['title','type','notes','caption','materials'])form.elements[k].value=t[k]||'';imageData=t.photo||'';imageVersion++;form.querySelector('.primary').disabled=false;preview()}};
function shiftPlan(source){let series=events.filter(e=>e.type==='Class'&&e.title.trim().toLowerCase()===source.title.trim().toLowerCase()&&(e.section||'').trim().toLowerCase()===(source.section||'').trim().toLowerCase()&&e.date+e.start>source.date+source.start&&!state.closures[e.date]&&!e.cancelled).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));let path=[source];for(let next of series){path.push(next);if(!next.notes&&!next.materials&&!next.photo&&!next.caption&&!tasks.some(t=>t.event===next.id))return path}return []}
$('#move').onclick=()=>{let src=events.find(e=>e.id===editing);if(!src)return;let path=shiftPlan(src);tool('Preview lesson move',`<p>${escape(src.title)} · ${escape(src.section||'All sections')}</p>${path.length?`<p>Saved notes, images and linked tasks move together. Times and explicit task deadlines stay fixed.</p><ol>${path.slice(1).map((v,i)=>`<li>${path[i].date} ${path[i].start} → ${v.date} ${v.start}</li>`).join('')}</ol><button id="applyShift" class="primary">Confirm move</button>`:'<p>Add a future meeting with the same class name and section and space for the lesson. Cancelled days are skipped.</p>'}`);if(path.length)$('#applyShift').onclick=async()=>{let dest=new Map(path.slice(1).map((v,i)=>[path[i].id,v.id]));for(let i=path.length-1;i>=0;i--)for(let k of ['notes','photo','caption','materials'])path[i][k]=i?path[i-1][k]||'':'';tasks=tasks.map(t=>dest.has(t.event)?{...t,event:dest.get(t.event)}:t);if(await commit()){toolsDialog.close();dialog.close();render();message('Lesson content moved to the next available meeting.')}}};
function scheduled(){let items=events.filter(e=>!state.closures[e.date]&&!e.cancelled).map(e=>({id:e.id,title:e.title,date:e.date,time:e.start,end:e.end}));for(let t of tasks.filter(t=>!t.done&&t.due)){let cl=events.find(e=>e.id===t.event);if(!cl||(!state.closures[cl.date]&&!cl.cancelled))items.push({id:t.id,title:'Due: '+t.title,date:t.due,time:'09:00',end:'09:05'})}return items}
function instant(item,time){return Date.parse(`${item.date}T${time}:00+08:00`)}
function exportCalendar(){let clean=s=>s.replace(/\\/g,'\\\\').replace(/[;\n,]/g,c=>c==='\n'?'\\n':'\\'+c),stamp=n=>new Date(n).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//JSCHED//Teacher Planner//EN'];for(let e of scheduled())lines.push('BEGIN:VEVENT','UID:'+e.id+'@jsched.local','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(instant(e,e.time)),'DTEND:'+stamp(instant(e,e.end)),'SUMMARY:'+clean(e.title),'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT10M','DESCRIPTION:JSCHED reminder','END:VALARM','END:VEVENT');lines.push('END:VCALENDAR');let url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar'})),a=document.createElement('a');a.href=url;a.download='JSCHED-reminders.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
let registration=null;
function reminders(){if(!state.alerts)return;let now=Date.now();for(let x of scheduled()){let start=instant(x,x.time),k=x.id+':'+start;if(now<start-600000||now>start+600000||state.sent[k])continue;state.sent[k]=true;let s=`${x.title} · ${x.time} Manila time`;message(s);if(registration&&globalThis.Notification?.permission==='granted')registration.showNotification('JSCHED reminder',{body:s,tag:k}).catch(()=>{});commit()}}
$('#alerts').onclick=()=>{
if(native||desktop){
 tool('Device reminders','<p>Schedule local reminders on this device, including when JSCHED is closed. Times are in Manila time.</p><label>Notify me<select id="leadTime"></select></label><button id="deviceAlerts" class="primary"></button><p id="alarmStatus" role="status"></p>');
 const select=$('#leadTime');for(const n of [0,5,10,15,30])select.add(new Option(n?n+' minutes before':'At the start',n));
 select.value=lead();select.onchange=async()=>{localStorage.setItem('jsched.lead',select.value);await reconcile()};
 const b=$('#deviceAlerts');const refresh=()=>b.textContent=state.alerts?'Turn reminders off':'Enable reminders';refresh();
 b.onclick=async()=>{try{if(native&&!state.alerts&&!await requestReminders()){$('#alarmStatus').textContent='Allow notifications in device settings.';return}
 state.alerts=!state.alerts;await commit();refresh()}catch(error){$('#alarmStatus').textContent=error.message}};return}
tool('Reminders',`<p>${navigator.onLine?'Online':'Offline'} · Manila time (UTC+8)</p><p>Get an alert 10 minutes before class. Task deadlines are checked at 9:00 AM. Keep JSCHED open for browser reminders.</p><button id="toggleAlerts" class="primary">${state.alerts?'Turn reminders off':'Enable reminders'}</button><hr><p>For offline alarms with JSCHED closed, import this snapshot into a device calendar that supports alarms. Export again after schedule changes.</p><button id="export">Download calendar with alarms</button><p id="permission" role="status"></p>`);$('#export').onclick=exportCalendar;$('#toggleAlerts').onclick=async()=>{state.alerts=!state.alerts;commit();let perm=globalThis.Notification?.permission;if(state.alerts&&perm==='default')try{perm=await Notification.requestPermission()}catch{}$('#permission').textContent=state.alerts?(perm==='granted'?'Browser and in-app reminders enabled.':'In-app reminders enabled. System notifications are unavailable or blocked.'):'Reminders disabled.';$('#toggleAlerts').textContent=state.alerts?'Turn reminders off':'Enable reminders';reminders()}};
if(native||desktop){await reconcile();document.addEventListener("visibilitychange",()=>{if(!document.hidden)reconcile()})}else{setInterval(reminders,15000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)reminders()});setTimeout(reminders,1000);}
async function replacePlanner(next){state=next;events=next.events;tasks=next.tasks;const ok=await commit();render();return ok}
setupSync({button:$('#pairDevices'),tool,dialog:toolsDialog,body,getState:()=>structuredClone(durable),replace:async next=>{state=next;events=next.events;tasks=next.tasks;const ok=await commit(true);render();return ok}});
if(desktop){
 const openTarget=id=>{
  const item=events.find(e=>e.id===id);
  if(item){calendar.select(item.date);location.hash='day';render();if(!dialog.open)editor(id)}
  else if(tasks.some(t=>t.id===id)){location.hash='tasks';render()}
 };
 await window.__TAURI__.event.listen('open-meeting',e=>openTarget(e.payload));
 const target=await desktopCommand('launch_target');if(target)openTarget(target);
 function missedSummary(){
  const now=Date.now(),before=Number(localStorage.getItem('jsched.alarm.lastSeen'))||now;
  localStorage.setItem('jsched.alarm.lastSeen',String(now));
  if(!state.alerts||now-before<300000)return;
  const recent=scheduled().filter(e=>{const at=instant(e,e.time)-lead()*60000;return at>Math.max(before,now-86400000)&&at<=now});
  if(recent.length)message(recent.length+' reminder time(s) passed while you were away.');
 }
 missedSummary();window.addEventListener('focus',missedSummary);window.addEventListener('pagehide',()=>localStorage.setItem('jsched.alarm.lastSeen',String(Date.now())));
}
setupBackup({button:$('#backup'),tool,body,getState:()=>structuredClone(durable),replace:async next=>{
 state=next;events=next.events;tasks=next.tasks;
 const ok=await commit();render();return ok;
}});
panel.onchange=e=>{let t=tasks.find(t=>t.id===e.target.dataset.task);if(t){t.done=e.target.checked;saveTasks()}};document.querySelector('.dock').addEventListener('click',e=>{
 const tab=e.target.closest('a[href^="#"]');if(!tab||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 e.preventDefault();if(location.hash!==tab.hash)history.pushState(null,'',tab.hash);
 document.querySelector('.more').open=false;render();window.scrollTo(0,0);
});window.addEventListener('jsched-holidays',()=>{if(location.hash==='#planner')render()});window.onhashchange=render;render()
})().catch(error=>{const notice=document.querySelector('#notice');notice.hidden=false;notice.textContent='JSCHED could not start: '+error.message;document.querySelector('#new').disabled=true});

