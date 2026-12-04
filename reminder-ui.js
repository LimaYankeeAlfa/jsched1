import {desktopCommand} from './native.js';
export function lead(){const n=Number(localStorage.getItem('jsched.lead')??10);return [0,5,10,15,30].includes(n)?n:10}
export async function windowsAlarms(plan){
 const items=await Promise.all(plan.map(async e=>{
  const title=e.title,body=[e.time+' Manila time',e.room,e.section].filter(Boolean).join(' · ');
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([e.key,e.at,title,body])));
  const signature=Array.from(new Uint8Array(hash).slice(0,8),n=>n.toString(16).padStart(2,'0')).join('');
  return {at:e.at,title,body,signature,uri:'jsched://meeting/'+encodeURIComponent(e.key)};
 }));
 // Skip starting PowerShell if the pending plan was already reconciled in this session.
 const signature=JSON.stringify(items);
 if(signature===windowsAlarms.previous)return;
 await desktopCommand('schedule_reminders',{items});
 windowsAlarms.previous=signature;
}
