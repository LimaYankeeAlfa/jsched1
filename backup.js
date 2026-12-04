import {Directory,Encoding,Filesystem} from '@capacitor/filesystem';
import {desktop,desktopCommand,native} from './native.js';

const image=value=>typeof value==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value);
const validId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value);
const validDate=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const time=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const types=['Class','Meeting','Preparation'];
function requireValue(ok){if(!ok)throw Error('This file contains invalid or incomplete JSCHED records.')}
function textFields(row,names){for(const name of names)requireValue(row[name]==null||typeof row[name]==='string')}
function checkList(list){
 requireValue(Array.isArray(list));const ids=new Set();
 for(const row of list){requireValue(row&&validId(row.id)&&!ids.has(row.id)&&typeof row.title==='string');ids.add(row.id)}
 return ids;
}
export function inspectBackup(file){
 requireValue(file?.format==='JSCHED'&&file.version===1);
 const s=file.planner,ids=checkList(s.events);checkList(s.tasks);checkList(s.library);
 for(const row of [...s.events,...s.library]){
  requireValue(types.includes(row.type)&&(!row.photo||image(row.photo)));
  textFields(row,['notes','materials','caption','room','section']);
 }
 for(const e of s.events){
  requireValue(validDate(e.date)&&time(e.start)&&time(e.end)&&e.start<e.end);
  requireValue(!e.seriesId||validId(e.seriesId));requireValue(!e.anchor||validDate(e.anchor));
  requireValue(!e.afterPhotos||(Array.isArray(e.afterPhotos)&&e.afterPhotos.every(image)));textFields(e,['afterNote']);
 }
 for(const t of s.tasks){requireValue((!t.event||ids.has(t.event))&&(!t.due||validDate(t.due))&&typeof t.done==='boolean');textFields(t,['audience'])}
 requireValue(s.closures&&typeof s.closures==='object'&&!Array.isArray(s.closures)&&typeof s.alerts==='boolean');
 for(const [d,c] of Object.entries(s.closures))requireValue(validDate(d)&&['Forced','Unforced'].includes(c.kind)&&typeof c.reason==='string');
 requireValue(file.wallpapers&&typeof file.wallpapers==='object'&&!Array.isArray(file.wallpapers));
 for(const [d,v] of Object.entries(file.wallpapers))requireValue(validDate(d)&&image(v));
 requireValue(!file.handle||/^[A-Za-z0-9_]{3,24}$/.test(file.handle));
 requireValue(!file.city||['Tacloban','Manila','Cebu','Davao'].includes(file.city));
 const photos=[...s.events,...s.library].filter(r=>r.photo).length+s.events.reduce((n,e)=>n+(e.afterPhotos?.length||0),0)+Object.keys(file.wallpapers).length;
 return s.events.filter(e=>e.type==='Class').length+' classes · '+s.events.length+' total meetings · '+s.tasks.length+' prep tasks · '+photos+' images';
}
function dataUrl(blob){return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(reader.error);reader.readAsDataURL(blob)})}
async function wallpapers(replacement){
 const db=await new Promise((ok,fail)=>{const r=indexedDB.open('jsched-wallpapers',1);r.onupgradeneeded=()=>r.result.createObjectStore('days');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
 try{
  const entries=[];
  await new Promise((ok,fail)=>{
   const tx=db.transaction('days',replacement?'readwrite':'readonly'),store=tx.objectStore('days');
   tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error);
   if(replacement){store.clear();for(const [k,v] of replacement)store.put(v,k)}
   else{const r=store.openCursor();r.onsuccess=()=>{const c=r.result;if(c){entries.push([c.key,c.value]);c.continue()}}}
  });
  return entries;
 }finally{db.close()}
}
async function exportFile(planner){
 delete planner.syncPending;
 for(const r of [...planner.events,...planner.library]){
  if(native&&r.photo?.startsWith('lessons/')){
   const {data}=await Filesystem.readFile({directory:Directory.Data,path:r.photo});
   r.photo='data:image/webp;base64,'+data;
  }
 }
 const background={};for(const [date,blob] of await wallpapers())background[date]=await dataUrl(blob);
 const backup={format:'JSCHED',version:1,planner,wallpapers:background,handle:localStorage.getItem('jsched.handle'),city:localStorage.getItem('jsched.weather.city')};
 inspectBackup(backup);
 const name='JSCHED-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',data=JSON.stringify(backup);
 if(desktop)return 'Saved to '+await desktopCommand('export_backup',{data});
 if(native){
  const {uri}=await Filesystem.writeFile({path:name,directory:Directory.Documents,encoding:Encoding.UTF8,data});
  return 'Saved in Documents: '+decodeURI(uri);
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
 return 'Backup downloaded.';
}
export function setupBackup({button,tool,body,getState,replace}){
 button.onclick=()=>{
  tool('Backup & restore','<button id="exportPlanner">Export backup</button><label>Choose backup to restore<input type="file" accept=".json,application/json"></label><p role="status"></p><button class="primary" hidden>Replace planner with this backup</button>');
  const output=body.querySelector('[role=status]'),picker=body.querySelector('input'),restore=body.querySelector('.primary'),save=body.querySelector('#exportPlanner');
  let pending;
  save.onclick=async()=>{save.disabled=true;try{output.textContent=await exportFile(getState())}catch(e){output.textContent='Export failed. '+e.message}finally{save.disabled=false}};
  picker.onchange=async()=>{
   const file=picker.files[0];pending=null;restore.hidden=true;if(!file)return;
   picker.disabled=true;
   try{const candidate=JSON.parse(await file.text());output.textContent=inspectBackup(candidate)+'. Restoring replaces the planner and its saved photos on this device.';pending=candidate;restore.hidden=false}
   catch(e){output.textContent='Cannot restore. '+e.message}finally{picker.disabled=false}
  };
  restore.onclick=async()=>{
   if(!pending)return;restore.disabled=picker.disabled=save.disabled=true;
   try{
    const pictures=[];for(const [d,v] of Object.entries(pending.wallpapers))pictures.push([d,await (await fetch(v)).blob()]);
    const previous=await wallpapers();await wallpapers(pictures);
    let ok=false;try{ok=await replace({...pending.planner,sent:{}})}finally{if(!ok)await wallpapers(previous)}
    if(!ok)throw Error('Could not save this backup on the device.');
    for(const [k,v] of [['jsched.handle',pending.handle],['jsched.weather.city',pending.city]]){if(v)localStorage.setItem(k,v);else localStorage.removeItem(k)}
    pending=null;restore.hidden=true;output.textContent='Planner restored.';window.dispatchEvent(new Event('hashchange'));
   }catch(e){output.textContent=e.message}finally{restore.disabled=picker.disabled=save.disabled=false}
  };
 };
}
