// No ICE servers: pairing and planner traffic stay between the two WebRTC peers.
export async function encodeCode(description){
 const bytes=new Uint8Array(await new Response(new Blob([JSON.stringify(description)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
 return 'JS1.'+btoa(String.fromCharCode(...bytes));
}
async function decodeCode(code){
 if(!code.startsWith('JS1.')||code.length>16000)throw Error('Invalid pairing code.');
 const bytes=Uint8Array.from(atob(code.slice(4)),c=>c.charCodeAt(0));
 const data=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
 if(!['offer','answer'].includes(data.type)||typeof data.sdp!=='string')throw Error('Invalid pairing description.');
 return data;
}
export function pairing(onChannel){
 const pc=new RTCPeerConnection({iceServers:[]});
 let acceptedChannel=false;
 pc.ondatachannel=e=>{if(acceptedChannel||e.channel.label!=='jsched'){e.channel.close();return}acceptedChannel=true;onChannel(e.channel)};
 async function local(description){
  await pc.setLocalDescription(description);
  if(pc.iceGatheringState!=='complete')await new Promise(resolve=>{
   const end=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',change);resolve()};
   const change=()=>{if(pc.iceGatheringState==='complete')end()};
   const timer=setTimeout(end,6000);pc.addEventListener('icegatheringstatechange',change);
  });
  if(!/^a=candidate:/m.test(pc.localDescription.sdp))throw Error('No local network address is available. Join Wi-Fi or a hotspot and allow local network access.');
  return encodeCode(pc.localDescription.toJSON());
 }
 return {
  offer:async()=>{acceptedChannel=true;onChannel(pc.createDataChannel('jsched'));return local(await pc.createOffer())},
  answer:async code=>{await pc.setRemoteDescription(await decodeCode(code));return local(await pc.createAnswer())},
  finish:async code=>pc.setRemoteDescription(await decodeCode(code)),
  binding:()=>[pc.localDescription,pc.remoteDescription].sort((a,b)=>a.type==='offer'?-1:1).map(d=>{
   const lines=d.sdp.split(/\r?\n/).filter(line=>line.startsWith('a=fingerprint:'));
   if(!lines.length || new Set(lines).size!==1 || !/^a=fingerprint:sha-256 (?:[0-9a-f]{2}:){31}[0-9a-f]{2}$/i.test(lines[0]))throw Error('Could not verify the encrypted connection.');
   return lines[0].toUpperCase();
  }).join('|'),
  fingerprint:async()=>{
   const prints=[pc.localDescription,pc.remoteDescription].map(d=>d.sdp.match(/a=fingerprint:sha-256 ([^\r\n]+)/i)?.[1]);
   if(prints.some(v=>!v))throw Error('Could not verify connection.');
   const h=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(prints.sort().join('|'))));
   return [...h.slice(0,4)].map(n=>n.toString(16).padStart(2,'0')).join(' ').toUpperCase();
  },close:()=>pc.close()
 };
}
export function messages(channel,onMessage,onError,limit=()=>limit()){
 let parts=[],length=0,serial=Promise.resolve();
 channel.onmessage=e=>{
  try{
   if(typeof e.data!=='string')throw Error('Invalid packet.');
   if(e.data==='!'){
    const msg=JSON.parse(parts.join(''));parts=[];length=0;
    serial=serial.then(()=>onMessage(msg)).catch(onError);return;
   }
   if(!e.data.startsWith('+')||(length+=e.data.length)>limit())throw Error('Sync payload too large.');
   parts.push(e.data.slice(1));
  }catch(err){onError(err)}
 };
 return async msg=>{
  const s=JSON.stringify(msg);
  for(let i=0;i<s.length;i+=3000){
   while(channel.bufferedAmount>128*1024){if(channel.readyState!=='open')throw Error('Connection lost.');await new Promise(r=>setTimeout(r,15))}
   // ASCII escaping preserves Unicode even when a surrogate pair crosses packets.
   channel.send('+'+s.slice(i,i+3000).replace(/[\uD800-\uDFFF]/g,c=>'\\u'+c.charCodeAt(0).toString(16)));
  }
  channel.send('!');
 };
}
