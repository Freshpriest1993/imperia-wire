// ROTWORKS Software — IMPERIA WIRE / IW-023B.4
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sample = `1984-05-11 06:00
REPORTS INDICATE SOVIET FORCES HAVE ENTERED NORTHERN IRAN.
---
1984-05-11 12:00
EMERGENCY CONSULTATIONS ARE UNDERWAY BETWEEN NATO GOVERNMENTS.
---
1984-05-12 03:00
DIPLOMATIC CONTACT HAS NOT BEEN RESTORED. FURTHER INFORMATION IS UNAVAILABLE.`;
  function parse(raw) {
    if (raw.length > 12000) throw new Error('Sequence exceeds 12,000 characters.');
    const blocks = raw.trim().split(/^\s*---[ \t]*$/m);
    if (blocks.length < 2 || blocks.length > 12) throw new Error('Enter 2–12 dispatches separated by a line containing only --- .');
    let previous = -Infinity;
    return blocks.map((block, i) => {
      const rows = block.trim().split(/\r?\n/);
      const stamp = rows.shift().trim();
      const content = rows.join('\n').trim();
      const n = i + 1;
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(stamp)) throw new Error(`Dispatch ${n}: timestamp must be YYYY-MM-DD HH:MM (UTC).`);
      const value = Date.parse(stamp.replace(' ', 'T') + ':00Z');
      if (!Number.isFinite(value) || new Date(value).toISOString().slice(0,16).replace('T',' ') !== stamp) throw new Error(`Dispatch ${n}: invalid calendar date or time.`);
      if (value <= previous) throw new Error(`Dispatch ${n}: timestamps must be strictly chronological.`);
      if (!content) throw new Error(`Dispatch ${n}: message is empty.`);
      previous = value;
      return {stamp, text: stamp + ' UTC\n\n' + content.toUpperCase()};
    });
  }
  function plan(dispatches, wrap, delay, hold, gap, bell) {
    if (![delay,hold,gap,bell].every(Number.isFinite) || delay<0 || hold<3 || hold>8 || gap<0 || gap>3 || bell<0) throw new Error('Invalid sequence timing.');
    let t = bell;
    const pages = dispatches.map((d,i) => {
      const rows = wrap(d.text);
      // Match B.2's 1440 × 1080 renderer: top 106, bottom reserve 90, line step 42.
      if (rows.length > 22) throw new Error(`Dispatch ${i+1}: too long for one screen (22 wrapped lines max). Split or shorten it.`);
      const chars = Array.from(rows.join('\n'));
      const start = t, printed = start + chars.length*delay/1000, end = printed + hold;
      t = end + (i<dispatches.length-1 ? gap : 0);
      return {chars,start,printed,end};
    });
    return {pages, end:t, delay, hold, gap};
  }
  function frame(sequence, elapsed) {
    for(let i=0;i<sequence.pages.length;i++){
      const p=sequence.pages[i];
      if(elapsed<p.start) return {black:true,index:i,text:'',complete:false};
      if(elapsed<p.end){
        const count=sequence.delay===0 ? p.chars.length : Math.min(p.chars.length, Math.max(0,Math.floor((elapsed-p.start)*1000/sequence.delay+1e-8)));
        return {black:false,index:i,text:p.chars.slice(0,count).join(''),complete:count===p.chars.length};
      }
    }
    return {black:true,index:sequence.pages.length,text:'',complete:true};
  }
  const api={parse,plan,frame,build:()=>null};
  window.wireCrisisSequence=api;
  const mode=$('iw-crisis-mode'), anchor=$('iw-crisis-audio-note') || $('iw-crisis-status');
  if(!mode || !anchor || $('iw-sequence-enabled')) return;
  const panel=document.createElement('div');
  panel.id='iw-sequence-panel';panel.style.cssText='border:1px solid #35513b;padding:12px;margin:12px 0';
  panel.innerHTML=`<p style="font-weight:bold;margin-top:0">SEQUENTIAL DISPATCHES // IW-023B.4</p>
    <label><input type="checkbox" id="iw-sequence-enabled" style="width:auto"> ENABLE MULTI-DISPATCH VIDEO</label>
    <div id="iw-sequence-options" hidden>
    <label for="iw-sequence-text">CHRONOLOGICAL DISPATCHES (UTC)</label>
    <textarea id="iw-sequence-text" maxlength="12000" rows="9" placeholder="1970-01-01 08:00&#10;FIRST DISPATCH&#10;---&#10;1970-01-01 09:00&#10;SECOND DISPATCH"></textarea>
    <label for="iw-sequence-hold">READING HOLD PER DISPATCH</label>
    <select id="iw-sequence-hold"><option value="3">3 SECONDS</option><option value="5" selected>5 SECONDS</option><option value="8">8 SECONDS</option></select>
    <label for="iw-sequence-gap">BLACK SCREEN BETWEEN DISPATCHES</label>
    <select id="iw-sequence-gap"><option value="0">NONE</option><option value="1" selected>1 SECOND</option><option value="2">2 SECONDS</option><option value="3">3 SECONDS</option></select>
    <button id="iw-sequence-example" type="button">LOAD FICTIONAL IRAN CRISIS EXAMPLE</button>
    <button id="iw-sequence-check" type="button">CHECK DISPATCHES</button>
    <p id="iw-sequence-status" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>
    <p style="font-size:11px">VIDEO EXPORT ONLY. Each block begins YYYY-MM-DD HH:MM (UTC); separate blocks with a line containing --- . Write all desired headings and classifications in the blocks. Your ordinary message, live preview and TXT/PNG exports are unchanged. Existing audio profile and soundtrack settings apply; ambience may continue during black intervals.</p>
    </div>`;
  anchor.after(panel);
  const enabled=$('iw-sequence-enabled'), options=$('iw-sequence-options'), raw=$('iw-sequence-text'), status=$('iw-sequence-status');
  function sync(){panel.hidden=mode.value!=='crisis';options.hidden=!enabled.checked;}
  function check(){
    try {
      const ctx=document.createElement('canvas').getContext('2d');
      window.wireCrisis.font(ctx);
      const dispatches=parse(raw.value);
      let delay=Number($('print-speed')?.value ?? 25);if(!Number.isFinite(delay)||delay<0)delay=25;
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) delay=0;
      // Use the same existing wrapping routine used by video.js.
      const p=plan(dispatches,t=>wrapCanvasLines(ctx,t,1240),delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),0);
      status.textContent=`${p.pages.length} dispatches valid. Estimated duration ${Math.ceil(p.end+1)} seconds (up to 3 seconds extra for initial bell).`;
      if(p.end+1>240)status.textContent+=' Exceeds the 240-second export limit.';
    } catch(e){status.textContent=e.message;}
  }
  mode.addEventListener('change',sync);enabled.addEventListener('change',sync);
  $('iw-sequence-example').addEventListener('click',()=>{if(raw.value.trim()){status.textContent='Clear the editor before loading the example; your text has not been overwritten.';return;}raw.value=sample;check();});
  $('iw-sequence-check').addEventListener('click',check);
  raw.addEventListener('input',()=>{status.textContent='';});
  api.build=(wrap,delay,bell)=> enabled.checked && mode.value==='crisis' ? plan(parse(raw.value),wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell) : null;
  sync();
})();
