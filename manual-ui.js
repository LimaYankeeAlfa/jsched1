import {Capacitor, registerPlugin} from '@capacitor/core';
import {newPairCode,normalizeCode} from './manual-auth.js';
const phone = registerPlugin('ManualPair');
export function manualControls({body, begin, fail, active}) {
  const invoke = window.__TAURI__?.core?.invoke;
  if (!invoke && Capacitor.getPlatform()!=='android') return () => {};
  const group = document.createElement('section');
  const start = document.createElement('button');
  start.textContent='Pair manually';
  group.append(start);
  const legacy = body.querySelector('[data-start]');
  legacy.before(group);
  let id, timer, stopped=false;
  const stop=()=>{
    stopped=true;
    clearTimeout(timer);
    group.hidden=true;
    if(id && invoke) invoke('manual_stop',{id}).catch(()=>{});
  };
  const current=()=>!stopped && active();
  const message=text=>{body.querySelector('[role=status]').textContent=text};
  start.onclick=async()=>{
    start.disabled=true;
    legacy.hidden=body.querySelector('[data-join]').hidden=true;
    try {
      if(invoke) {
        const pin=newPairCode();
        const pc=begin(true,pin);
        const offer=await pc.offer();
        if(!current())return;
        id=crypto.randomUUID();
        await invoke('manual_start',{id,offer});
        if(!current()){stop();return}
        const code=document.createElement('strong');
        code.style.cssText='display:block;font:700 2.5rem monospace;letter-spacing:.18em';
        code.textContent=pin;
        group.replaceChildren(code);
        message('On Android, select this PC and enter the code within two minutes.');
        async function poll(){
          if(!current())return;
          try{
            const answer=await invoke('manual_answer',{id});
            if(!current())return;
            if(answer) await pc.finish(answer);
            else timer=setTimeout(poll,350);
          }catch(e){fail(e)}
        }
        await poll();
      } else {
        message('Searching for nearby PCs…');
        const {pcs}=await phone.discover();
        if(!current())return;
        if(!pcs.length){message('No PC found. Open Pair manually on Windows, then search again on the same Wi-Fi or hotspot.');start.disabled=false;start.textContent='Search again';return}
        const form=document.createElement('form');
        form.innerHTML='<label>Nearby PC<select></select></label><label>Pairing code<input required maxlength="4" minlength="4" pattern="[A-Za-z0-9]{4}" autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="K7MP"></label><button>Pair and sync</button>';
        const select=form.querySelector('select');
        pcs.forEach((p,i)=>select.add(new Option(p.name+' · '+p.address,String(i))));
        group.replaceChildren(form);
        message('Enter the four characters shown on Windows.');
        form.onsubmit=async e=>{
          e.preventDefault();
          try{
            const input=form.querySelector('input');
            const pin=normalizeCode(input.value);
            const {address,id}=pcs[select.selectedIndex];
            form.querySelector('button').disabled=true;
            const pc=begin(false,pin);
            const {offer}=await phone.exchange({address,id});
            if(!current())return;
            const answer=await pc.answer(offer);
            if(!current())return;
            await phone.exchange({address,id,answer});
          }catch(err){fail(err)}
        };
      }
    }catch(e){fail(e)}
  };
  return stop;
}
