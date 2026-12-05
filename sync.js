import {manualControls} from './manual-ui.js';
import {shortAuth} from './manual-auth.js';
import qr from './vendor/pair-qr.js';
import {pairing,messages} from './peer.js';
import {snapshot,merge,applyRecords} from './sync-model.js';
import {inspectBackup} from './backup.js';
import {Filesystem,Directory} from '@capacitor/filesystem';

const idKey='jsched.sync.device';
function deviceId(){
 let id=localStorage.getItem(idKey);if(!id){id=crypto.randomUUID();localStorage.setItem(idKey,id)}return id;
}
async function checkpoint(key,value){
 const db=await new Promise((ok,fail)=>{const r=indexedDB.open('jsched-pairs',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
 try{return await new Promise((ok,fail)=>{
  const tx=db.transaction('checkpoints',value?'readwrite':'readonly'),s=tx.objectStore('checkpoints'),r=value?s.put(value,key):s.get(key);
  tx.oncomplete=()=>ok(value||r.result||{});tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error);
 })}finally{db.close()}
}
function validRows(rows,media){
 if(!rows||Array.isArray(rows)||typeof rows!=='object')throw Error('Invalid sync records.');
 const allowed=new Set(media?['photo','afterPhotos']:['title','type','section','date','start','end','room','notes','materials','caption','seriesId','anchor','afterNote','cancelled','event','due','audience','done','kind','reason','photoSignature']);
 for(const [key,row] of Object.entries(rows)){
  if(!/^(events|tasks|library|closures)\/[a-zA-Z0-9_-]+$/.test(key)||!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!allowed.has(k)))throw Error('Invalid sync record.');
 }
}
function assertPlanner(s){
 // Local file references on mobile are valid, but may never originate from a peer.
 const check=structuredClone(s);for(const e of [...check.events,...check.library])if(/^lessons\/[a-zA-Z0-9_-]+\.webp$/.test(e.photo))e.photo='';
 inspectBackup({format:'JSCHED',version:1,planner:check,wallpapers:{}});
 const active=check.events.filter(e=>!e.cancelled).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
 for(let i=1;i<active.length;i++)if(active[i-1].date===active[i].date&&active[i-1].end>active[i].start)throw Error('Time conflict on '+active[i].date+'. Adjust the overlapping classes and retry.');
}
async function mediaInventory(state){
 const rows=snapshot(state,true),blobs=new Map(),memo=new Map();
 async function ref(data){
  if(!data)return '';
  if(memo.has(data))return memo.get(data);
  let url=data;if(data.startsWith('lessons/'))url='data:image/webp;base64,'+(await Filesystem.readFile({path:data,directory:Directory.Data})).data;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url))),n=>n.toString(16).padStart(2,'0')).join('');
  blobs.set(hash,url);memo.set(data,hash);return hash;
 }
 for(const row of Object.values(rows)){row.photo=await ref(row.photo);if(row.afterPhotos)row.afterPhotos=await Promise.all(row.afterPhotos.map(ref))}
 return {rows,blobs};
}
function needed(rows,blobs){return [...new Set(Object.values(rows).flatMap(r=>[r.photo,...r.afterPhotos||[]]).filter(h=>h&&!blobs.has(h)))]}
function resolveMedia(rows,blobs){
 const result=structuredClone(rows);
 for(const row of Object.values(result)){
  function read(h){if(!h)return '';const url=blobs.get(h);if(typeof url!=='string'||!/^data:image\/(webp|jpeg|png);base64,/.test(url))throw Error('Missing photo. Retry sync.');return url}
  row.photo=read(row.photo);if(row.afterPhotos)row.afterPhotos=row.afterPhotos.map(read);
 }
 return result;
}
export function setupSync({button,tool,dialog,body,getState,replace}){
 let linked=null;
 window.addEventListener('jsched-local-edit',()=>linked?.queue());
 button.onclick=()=>{
  if(linked){
   tool('Sync devices','<p data-live role="status"></p><button data-sync-now>Sync now</button> <button data-end>Disconnect</button>');
   body.querySelector('[data-live]').textContent=linked.status();
   body.querySelector('[data-sync-now]').onclick=()=>linked?.queue();
   body.querySelector('[data-end]').onclick=()=>{linked?.stop();dialog.close()};
   return;
  }
  tool('Sync devices','<p>Connect both devices to the same Wi-Fi or hotspot. Open this screen on both. Start on Windows, then join on the phone.</p><button data-start>Start pairing</button> <button data-join>Join pairing</button><section class="sync-code" hidden><label>My pairing code<textarea readonly></textarea></label><canvas></canvas><button data-copy>Copy code</button></section><section data-input hidden><label>Code from the other device<textarea placeholder="Paste the code or use your camera app to scan its QR"></textarea></label><button data-accept>Use code</button></section><p role="status"></p><button data-verify hidden>Codes match · Sync now</button>');
  const el=s=>body.querySelector(s),status=el('[role=status]'),verify=el('[data-verify]'),output=el('.sync-code'),input=el('[data-input]');
  let appliedText,syncTimer,watchdog,pc,host,send,connected=false,approved=false,otherApproved=false,peer,phase='text',inv,proposal,captured,closed=false,lastResult='';
  const last=localStorage.getItem('jsched.sync.last');status.textContent=(last?'Last completed sync: '+new Date(Number(last)).toLocaleString():'Ready to pair.')+' · '+(getState().syncPending?.length||0)+' local records waiting.';
  let manual=false, pin, auth, verified=false, deadline, authPhase='initial';
  const stopManual=manualControls({body,active:()=>!closed,fail,begin:(isHost,code)=>{
   manual=true;pin=code;host=isHost;pc=pairing(channel);
   deadline=setTimeout(()=>fail(Error('Pairing code expired.')),120000);
   return pc;
  }});
  function close(){stopManual();clearTimeout(deadline);clearTimeout(syncTimer);clearTimeout(watchdog);closed=true;linked=null;pc?.close();dialog.removeEventListener('close',onDismiss)}
  function onDismiss(){if(!linked)close()}
  function updateLive(text){status.textContent=text;const live=body.querySelector('[data-live]');if(live)live.textContent=text}
  async function again(){
   if(closed||lastResult!=='done')return;
   if(document.hidden||document.querySelector('dialog[open]:not(#tools)')){syncTimer=setTimeout(()=>again().catch(fail),1500);return}
   lastResult='';phase='text';updateLive('Syncing planner changes…');
   await send({kind:host?'start':'request'});
  }
  function queue(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>again().catch(fail),800)}
  dialog.addEventListener('close',onDismiss);
  function fail(e){if(closed)return;updateLive((e.message||String(e))+' Close and reopen Sync devices to retry.');verify.disabled=true;close()}
  function code(value){
   output.hidden=false;output.querySelector('textarea').value=value;
   try{qr.draw(output.querySelector('canvas'),value)}catch{output.querySelector('canvas').hidden=true}
   el('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(value)}catch{output.querySelector('textarea').select()}};
  }
  function pick(key,field,a,b){
   const describe=v=>v===undefined?'Deleted':JSON.stringify(v).slice(0,300);
   // For two live records, resolve attachments in the media phase.
   if(field==='photoSignature')return a;
   const answer=prompt('Both devices changed '+key+' ('+field+').\n1 · This device: '+describe(a)+'\n2 · Other device: '+describe(b)+'\nEnter 1 or 2. Cancel stops sync.');
   if(answer!=='1'&&answer!=='2')throw Error('Conflict review cancelled.');
   return answer==='1'?a:b;
  }
  async function inventory(){
   const current=getState();captured=JSON.stringify(current);
   inv=await mediaInventory(current);
   if(phase==='text'){
    const rows=snapshot(current);
    for(const [k,v] of Object.entries(inv.rows))rows[k].photoSignature=JSON.stringify(v);
    inv={rows,blobs:new Map()};
   }
  }
  async function apply(){
   if(document.querySelector('dialog[open]:not(#tools)'))throw Error('Finish the open editor before syncing.');
   if(JSON.stringify(getState())!==captured)throw Error('Planner changed during sync.');
   const rows=phase==='text'?proposal:resolveMedia(proposal,inv.blobs);
   const next=applyRecords(getState(),rows,phase==='media');assertPlanner(next);
   if(!await replace(next))throw Error('Planner could not be saved.');
   if(phase==='text')appliedText=JSON.stringify(snapshot(getState()));
  }
  async function advance(){
   if(phase==='text'){phase='media';status.textContent='Schedules saved. Checking lesson and reflection photos…';await send({kind:'media'});}
   else{await send({kind:'done'});await finish()}
  }
  async function finish(){const next=getState();if(JSON.stringify(snapshot(next))===appliedText)next.syncPending=[];if(!await replace(next))throw Error('Could not save sync receipt.');localStorage.setItem('jsched.sync.last',String(Date.now()));status.textContent='Sync complete. Both devices saved the planner and its class photos.';lastResult='done';verify.hidden=true;linked={queue,stop:close,status:()=>'Paired · Last sync '+new Date(Number(localStorage.getItem('jsched.sync.last'))).toLocaleTimeString()};updateLive('Sync complete. Both devices saved the planner and its class photos.');if(getState().syncPending?.length)queue()}
  async function receive(msg){
   if(closed)return;
   if(manual&&!verified){
    const session=await auth;
    if(!session || closed)throw Error('Pairing session unavailable.');
    try{
     if(host && authPhase==='initial' && msg.kind==='response'){
      const confirmation=await session.verify(msg);
      if(closed)return;
      await send(confirmation);
     }else if(!host && authPhase==='initial' && msg.kind==='challenge'){
      authPhase='awaiting confirmation';
      await send(await session.answer(msg));return;
     }else if(!host && authPhase==='awaiting confirmation' && msg.kind==='confirmed'){
      await session.verify(msg);
     }else throw Error('Unexpected proof');
    }catch{throw Error('Pairing failed. Start again with a new code.')}
    if(closed)return;
    verified=true;approved=true;clearTimeout(deadline);stopManual();
    await send({kind:'approved',id:deviceId()});return;
   }
   if(msg.kind==='approved'){
    if(!/^[a-f0-9-]{36}$/.test(msg.id))throw Error('Invalid device ID.');
    peer=msg.id;otherApproved=true;if(approved&&host)await send({kind:'start'});return;
   }
   if(!approved||!otherApproved)throw Error('Device verification required.');
   if(host&&msg.kind==='request'){if(lastResult==='done'){phase='text';lastResult='';await send({kind:'start'})}return}
   if(!host&&['start','media'].includes(msg.kind)){
    lastResult='';
    if(msg.kind==='media')await checkpoint(peer+'text',proposal);
    phase=msg.kind==='start'?'text':'media';status.textContent=phase==='text'?'Comparing schedules…':'Schedules saved. Comparing photos…';
    await inventory();await send({kind:'rows',rows:inv.rows});return;
   }
   if(host&&msg.kind==='rows'){
    validRows(msg.rows,phase==='media');await inventory();
    const base=await checkpoint(peer+phase);
    proposal=merge(base,inv.rows,msg.rows,pick);
    if(phase==='text')assertPlanner(applyRecords(getState(),proposal,false));
    await send({kind:'proposal',rows:proposal,need:neededForPhase()});return;
   }
   if(!host&&msg.kind==='proposal'){
    proposal=msg.rows;validRows(proposal,phase==='media');
    await send({kind:'assets',assets:assets(msg.need),need:neededForPhase()});return;
   }
   if(host&&msg.kind==='assets'){
    await acceptAssets(msg.assets);
    await send({kind:'commit',assets:assets(msg.need)});return;
   }
   if(!host&&msg.kind==='commit'){await acceptAssets(msg.assets);await apply();await send({kind:'saved'});return}
   if(host&&msg.kind==='saved'){await apply();await checkpoint(peer+phase,proposal);await advance();return}
   if(!host&&msg.kind==='done'){await checkpoint(peer+'media',proposal);await finish();return}
   throw Error('Unexpected sync message.');
  }
  function neededForPhase(){return phase==='media'?needed(proposal,inv.blobs):[]}
  function assets(keys){
   if(!Array.isArray(keys)||keys.some(k=>!inv.blobs.has(k)))throw Error('Requested attachment unavailable.');
   return keys.map(k=>[k,inv.blobs.get(k)]);
  }
  async function acceptAssets(items){
   for(const [hash,data] of items){
    if(typeof data!=='string'||!/^data:image\/(webp|png|jpeg);base64,/.test(data))throw Error('Invalid photo.');
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))),v=>v.toString(16).padStart(2,'0')).join('');
    if(hash!==digest)throw Error('Photo verification failed.');inv.blobs.set(hash,data);
   }
  }
  function channel(ch){
   send=messages(ch,receive,fail,()=>approved&&otherApproved?128*1024*1024:4096);
   ch.onopen=async()=>{try{connected=true;clearTimeout(watchdog);input.hidden=output.hidden=true;if(manual){
    status.textContent='Checking pairing code…';
    auth=shortAuth(host,pin,pc.binding());pin=null;
    const session=await auth;if(!closed && host)await send(session.challenge);
    return;
   }status.textContent='Compare on both screens: '+await pc.fingerprint();verify.hidden=false}catch(e){fail(e)}};
   ch.onclose=()=>{if(!closed)fail(Error('Connection closed. Saved schedules are available offline.'))};
   ch.onerror=()=>fail(Error('Peer connection failed.'));
  }
  function begin(isHost){
   stopManual();host=isHost;pc=pairing(channel);el('[data-start]').hidden=el('[data-join]').hidden=true;input.hidden=false;
   status.textContent=host?'Scan or copy this offer to the phone, then paste its reply here.':'Paste the offer from Windows, then send your reply back.';
  }
  el('[data-start]').onclick=async()=>{try{begin(true);code(await pc.offer())}catch(e){fail(e)}};
  el('[data-join]').onclick=()=>{try{begin(false)}catch(e){fail(e)}};
  el('[data-accept]').onclick=async()=>{try{
   const value=input.querySelector('textarea').value.trim();
   if(host)await pc.finish(value);else code(await pc.answer(value));input.hidden=true;
   if(!connected){status.textContent=host?'Connecting over the local network…':'Return this reply code to the first device.';
    watchdog=setTimeout(()=>{if(!connected)fail(Error('Devices could not connect. Try the same personal hotspot and allow local network access.'))},host?45000:180000)}
  }catch(e){fail(e)}};
  verify.onclick=async()=>{try{if(!connected)return;approved=true;verify.disabled=true;status.textContent='Waiting for peer approval…';await send({kind:'approved',id:deviceId()});if(otherApproved&&host)await send({kind:'start'})}catch(e){fail(e)}};
 };
}
