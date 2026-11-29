export function calendarScreen({today,events,state,weekStart,openWeek,openEvent,openNew}){
 let selected=today;
 const $=s=>document.querySelector(s);
 const at=s=>new Date(s+'T12:00:00');
 const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const label=(d,opts)=>at(d).toLocaleDateString('en-US',opts);
 const mode=()=>location.hash.slice(1)||'year';
 const root=$('#overview');
 const shift=(s,unit,n)=>{let d=at(s);if(unit==='day')d.setDate(d.getDate()+n);else{const day=d.getDate();d.setDate(1);if(unit==='year')d.setFullYear(d.getFullYear()+n);else d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}return iso(d)};
 function navigate(m){if(m==='planner')openWeek(selected);if(mode()===m)render();else location.hash=m}
 function button(text,fn,name){let b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;if(name)b.setAttribute('aria-label',name);return b}
 function monthGrid(y,m,compact){const start=new Date(y,m,1,12),section=document.createElement('section');section.className='month-block';if(compact){const title=button(start.toLocaleString('en-US',{month:'short'}),()=>{selected=iso(start);navigate('month')},start.toLocaleString('en-US',{month:'long',year:'numeric'}));title.className='month-name';if(today.startsWith(iso(start).slice(0,7)))title.classList.add('current');section.append(title)}
 let g=document.createElement('div');g.className='dates';for(const l of 'SMTWTFS'){let span=document.createElement('span');span.textContent=l;g.append(span)}for(let i=0;i<start.getDay();i++)g.append(document.createElement('i'));
 for(let d=1;d<=new Date(y,m+1,0).getDate();d++){const dt=new Date(y,m,d,12),s=iso(dt),count=events().filter(e=>e.date===s).length,closed=state().closures[s];const b=button(d,()=>{selected=s;navigate('day')},label(s,{dateStyle:'full'})+(closed?', cancelled':'')+`, ${count} events`);if(s===today)b.classList.add('today');if([0,6].includes(dt.getDay()))b.classList.add('weekend');if(count)b.classList.add('planned');if(closed)b.classList.add('closed');g.append(b)}section.append(g);return section}
 function render(){const m=mode(),active=['year','month','day'].includes(m);root.hidden=!active;document.body.classList.toggle('overview-mode',active);document.querySelectorAll('.dock a').forEach(a=>{if(a.hash==='#'+m)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});$('#handle').textContent='@'+(localStorage.getItem('jsched.handle')||'teacher');$('#pageTitle').textContent={year:selected.slice(0,4),month:label(selected,{month:'long',year:'numeric'}),day:label(selected,{weekday:'short',month:'short',day:'numeric'}),tasks:'Prep checklist',planner:'Weekly planner'}[m]||'Weekly planner';if(!active)return false;
 root.replaceChildren();let controls=document.createElement('div');controls.className='cal-controls';controls.append(button('‹',()=>{selected=shift(selected,m,-1);render()},'Previous '+m),button('Today',()=>{selected=today;render()}),button('›',()=>{selected=shift(selected,m,1);render()},'Next '+m));root.append(controls);
 let d=at(selected);if(m==='day'){let items=events().filter(e=>e.date===selected).sort((a,b)=>a.start.localeCompare(b.start)),c=state().closures[selected];if(c){let p=document.createElement('p');p.textContent=`Cancelled · ${c.kind} · ${c.reason}`;root.append(p)}for(let e of items){let b=button(`${e.start}–${e.end}   ${e.title}${e.room?' · '+e.room:''}`,()=>openEvent(e.id));b.className='day-entry';root.append(b)}if(!items.length){let p=document.createElement('p');p.textContent='No events scheduled.';root.append(p)}root.append(button('Open weekly planner',()=>navigate('planner')));return true}
 let grid=document.createElement('div');grid.className=m==='year'?'year-grid':'single-month';for(let i=0;i<(m==='year'?12:1);i++)grid.append(monthGrid(d.getFullYear(),m==='year'?i:d.getMonth(),m==='year'));root.append(grid);return true}
 $('.dock a[href="#planner"]').onclick=e=>{e.preventDefault();navigate('planner')};
 $('#handle').onclick=()=>{let input=$('#username');input.value=localStorage.getItem('jsched.handle')||'teacher';$('#profileDialog').showModal();input.select()};
 $('#handleForm').onsubmit=e=>{e.preventDefault();let v=$('#username').value.trim().replace(/^@/,'');if(!/^[A-Za-z0-9_]{3,24}$/.test(v)){$('#handleError').textContent='Use 3–24 letters, numbers or underscores.';return}localStorage.setItem('jsched.handle',v);$('#handleError').textContent='';$('#profileDialog').close();render()};
 $('#closeProfile').onclick=()=>$('#profileDialog').close();
 return {render,date:()=>['year','day','month'].includes(mode())?selected:weekStart()};
}
