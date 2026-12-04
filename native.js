import { Capacitor } from '@capacitor/core';
import { SQLiteConnection, CapacitorSQLite } from '@capacitor-community/sqlite';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { LocalNotifications as alarms } from '@capacitor/local-notifications';
import { schema, statements, alarmPlan } from './model.js';

export const native=Capacitor.isNativePlatform();
export const desktop=typeof window.__TAURI__?.core?.invoke==='function';
export async function desktopCommand(name,args) {
  try{return await window.__TAURI__.core.invoke(name,args)}
  catch(error){throw new Error(String(error))}
}
let db;
export async function openPlanner(){
  if(desktop)return desktopCommand('load_planner');
  if(!native) return JSON.parse(localStorage.getItem('jsched.v2')||'null');
  const sqlite=new SQLiteConnection(CapacitorSQLite);
  db=await sqlite.createConnection('jsched',false,'no-encryption',1,false);
  await db.open();
  await db.execute('PRAGMA foreign_keys=ON;',false);
  await db.execute(schema);
  const rows=async sql=>(await db.query(sql)).values||[];
  const [settings]=await rows('SELECT * FROM settings');
  if(!settings) return null;
  return {
    events:(await rows('SELECT m.*,l.notes,l.materials,l.caption,l.photo,r.note AS afterNote,r.photos AS afterPhotos,o.seriesId,o.anchor,o.cancelled FROM meetings m LEFT JOIN occurrence o ON o.meeting=m.id LEFT JOIN lessons l ON l.meeting=m.id LEFT JOIN reflections r ON r.meeting=m.id')).map(e=>({...e,afterPhotos:JSON.parse(e.afterPhotos||'[]')})),
    syncPending:(await rows('SELECT key FROM sync_pending')).map(x=>x.key),
    tasks:(await rows('SELECT * FROM tasks')).map(t=>({...t,done:Boolean(t.done)})),
    closures:Object.fromEntries((await rows('SELECT * FROM closures')).map(c=>[c.date,{kind:c.kind,reason:c.reason}])),
    library:await rows('SELECT * FROM templates'),alerts:Boolean(settings.alerts),sent:{}
  };
}
export async function writePlanner(state) {
  if(desktop)await desktopCommand('save_planner',{planner:state});
  else if(native) await db.executeSet(statements(state),true);
  else localStorage.setItem('jsched.v2',JSON.stringify(state));
}
export async function savePhoto(data) {
  if(!native) return data;
  const path='lessons/'+crypto.randomUUID()+'.webp';
  await Filesystem.writeFile({directory:Directory.Data,path,data:data.split(',')[1],recursive:true});
  return path;
}
export async function photoUrl(path) {
  if(!native||!path.startsWith('lessons/')) return path;
  const {uri}=await Filesystem.getUri({directory:Directory.Data,path});
  return Capacitor.convertFileSrc(uri);
}
export async function requestReminders() {
  return (await alarms.requestPermissions()).display==='granted';
}
export async function syncAlarms(state,lead=10) {
  if(!native) return;
  const pending=(await alarms.getPending()).notifications;
  const desired=alarmPlan(state,Date.now(),lead);
  const existing=new Map(pending.map(n=>[n.extra?.signature,n]));
  const wanted=new Set(desired.map(e=>JSON.stringify([e.key,e.at,e.title])));
  const stale=pending.filter(n=>!wanted.has(n.extra?.signature));
  if(stale.length) await alarms.cancel({notifications:stale.map(({id})=>({id}))});
  if(!desired.length) return;
  if((await alarms.checkPermissions()).display!=='granted') throw Error('Allow notifications in system settings.');
  const android=Capacitor.getPlatform()==='android';
  if(android) await alarms.createChannel({id:'teacher',name:'Teacher reminders',importance:4});
  const used=new Set(pending.map(n=>n.id)); let next=1;
  const notifications=[];
  for(const e of desired){
    const signature=JSON.stringify([e.key,e.at,e.title]);
    if(existing.has(signature)) continue;
    while(used.has(next)) next++;
    notifications.push({id:next++,title:'JSCHED reminder',body:e.title+' · '+e.time+' Manila time',schedule:{at:new Date(e.at),allowWhileIdle:true},extra:{signature},...(android?{channelId:'teacher'}:{})});
  }
  if(notifications.length) await alarms.schedule({notifications});
}


export async function weatherCache(city,value){
 const key='jsched.forecast.'+city;
 if(value){
  if(native)await db.run('INSERT OR REPLACE INTO weather_cache VALUES (?,?)',[city,JSON.stringify(value)]);
  else localStorage.setItem(key,JSON.stringify(value));
  return;
 }
 const raw=native?(await db.query('SELECT payload FROM weather_cache WHERE city=?',[city])).values?.[0]?.payload:localStorage.getItem(key);
 return raw?JSON.parse(raw):null;
}
