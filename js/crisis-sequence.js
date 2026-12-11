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
  // IW-024C: explicit sequence composition
  // Only remove exact matching IW-020 wrapper pairs already represented by
  // the persistent B security header. Never edit the user's source text.
  function cleanForScreen(text, marks) {
    const original=String(text);
    const rows=original.split(/\r?\n/);
    const known=new Set(['UNCLASSIFIED','CONFIDENTIAL','SECRET','TOP SECRET','TOP SECRET / SENSITIVE','NODIS','EXDIS','EYES ONLY']);
    const visible=new Set((marks||[]).map(m=>String(m).trim().toUpperCase()));
    const remove=new Set();
    for(let i=0;i<rows.length;i++){
      const m=rows[i].match(/^=== (.+) \/\/ FICTIONAL ROLEPLAY ===$/);
      if(!m || m[1].startsWith('END '))continue;
      const parts=m[1].split(' // ');
      if(!parts.length || !parts.every(x=>known.has(x)&&visible.has(x)))continue;
      const ending=`=== END ${m[1]} // FICTIONAL ROLEPLAY ===`;
      const j=rows.indexOf(ending,i+1);
      if(j<0)continue;
      remove.add(i);remove.add(j);
      if(rows[i+1]==='')remove.add(i+1);
      if(rows[j-1]==='')remove.add(j-1);
      i=j;
    }
    return remove.size ? rows.filter((_,i)=>!remove.has(i)).join('\n') : original;
  }
  function screenText(text, config=window.wireCrisis?.settings()) {
    return config?.enabled ? cleanForScreen(text,config.markings) : text;
  }
  function compose(kind, primary, rawText, wrap, marks) {
    if(kind!=='dispatches' && kind!=='combined')throw new Error('Invalid sequence composition.');
    const entries=parse(rawText).map(d=>({...d,text:cleanForScreen(d.text,marks)}));
    if(kind==='dispatches')return entries;
    if(!String(primary).trim())throw new Error('Primary transmission is empty.');
    // Primary content can span several screens. Pre-wrap once and preserve every row.
    const rows=wrap(cleanForScreen(primary,marks));
    const pages=[];
    for(let i=0;i<rows.length;i+=22)pages.push({rows:rows.slice(i,i+22),primary:true});
    return pages.concat(entries);
  }
  function plan(dispatches, wrap, delay, hold, gap, bell) {
    if (![delay,hold,gap,bell].every(Number.isFinite) || delay<0 || hold<3 || hold>8 || gap<0 || gap>3 || bell<0) throw new Error('Invalid sequence timing.');
    let t = bell;
    const pages = dispatches.map((d,i) => {
      const rows = d.rows || wrap(d.text);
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
  const api={parse,plan,frame,compose,cleanForScreen,screenText,build:()=>null};
  window.wireCrisisSequence=api;
  const mode=$('iw-crisis-mode'), anchor=$('iw-crisis-audio-note') || $('iw-crisis-status');
  if(!mode || !anchor || $('iw-sequence-enabled')) return;
  const panel=document.createElement('div');
  panel.id='iw-sequence-panel';panel.style.cssText='border:1px solid #35513b;padding:12px;margin:12px 0';
  panel.innerHTML=`<p style="font-weight:bold;margin-top:0">SEQUENCE COMPOSITION // IW-024C</p>
    <label for="iw-sequence-composition">VIDEO COMPOSITION</label>
    <select id="iw-sequence-composition">
      <option value="primary" selected>PRIMARY TRANSMISSION ONLY</option>
      <option value="dispatches">SEQUENTIAL DISPATCHES ONLY</option>
      <option value="combined">COMBINED — PRIMARY THEN DISPATCHES</option>
    </select>
    <p id="iw-composition-note" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>
    <div id="iw-sequence-options" hidden>
    <label for="iw-sequence-text">CHRONOLOGICAL DISPATCHES (UTC)</label>
    <textarea id="iw-sequence-text" maxlength="12000" rows="9" placeholder="1970-01-01 08:00&#10;FIRST DISPATCH&#10;---&#10;1970-01-01 09:00&#10;SECOND DISPATCH"></textarea>
    <label for="iw-sequence-hold">READING HOLD PER DISPATCH</label>
    <select id="iw-sequence-hold"><option value="3">3 SECONDS</option><option value="5" selected>5 SECONDS</option><option value="8">8 SECONDS</option></select>
    <label for="iw-sequence-gap">BLACK SCREEN BETWEEN DISPATCHES</label>
    <select id="iw-sequence-gap"><option value="0">NONE</option><option value="1" selected>1 SECOND</option><option value="2">2 SECONDS</option><option value="3">3 SECONDS</option></select>
    <button id="iw-sequence-example" type="button">LOAD FICTIONAL IRAN CRISIS EXAMPLE</button>
    <button id="iw-sequence-check" type="button">CHECK DISPATCHES</button>
    <label><input type="checkbox" id="iw-sequence-silent-gaps" checked style="width:auto"> MUTE RADIO STATIC AND HUM BETWEEN DISPATCHES</label>
    <button id="iw-sequence-preview" type="button">PREVIEW SELECTED COMPOSITION (SILENT)</button>
    <button id="iw-sequence-export-text" type="button">EXPORT SELECTED COMPOSITION (.TXT)</button>
    <div id="iw-sequence-preview-box" hidden>
      <canvas id="iw-sequence-preview-canvas" width="1440" height="1080" style="width:100%;height:auto;background:#000;display:block" aria-label="Silent sequence preview"></canvas>
      <p id="iw-sequence-preview-status" role="status"></p>
      <button id="iw-sequence-stop" type="button">CLOSE PREVIEW</button>
    </div>
    <p id="iw-sequence-status" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>
    <p style="font-size:11px">Each block begins YYYY-MM-DD HH:MM (UTC); separate blocks with --- . Write desired headings and classifications in the blocks. The selected composition controls video, dedicated sequence preview and sequence TXT export. Ordinary playback, regular TXT and PNG export still use the primary transmission. The video and sequence preview omit duplicate applied security wrappers when the same marks appear in the persistent header. Soundtracks are independent of gap muting.</p>
    </div>`;
  anchor.after(panel);
  const composition=$('iw-sequence-composition'), options=$('iw-sequence-options'), raw=$('iw-sequence-text'), status=$('iw-sequence-status');
  function sync(){
    panel.hidden=mode.value!=='crisis';options.hidden=composition.value==='primary';
    const note=$('iw-composition-note');
    note.textContent=composition.value==='primary'
      ? 'RECORDING: primary transmission only. The ordinary preview shows this source; any dispatches remain saved in the editor for this session.'
      : composition.value==='combined'
      ? 'RECORDING: primary transmission FIRST, then UTC dispatches. Long primary text is split into readable screens. Use Preview Sequence for the full video composition.'
      : 'RECORDING: timestamped dispatches ONLY. The ordinary preview still shows the primary source; use Preview Sequence for the actual video composition.';
  }
  function check(){
    try {
      const p=makePlan();if(!p)throw new Error('Select a sequential or combined composition in Crisis Mode first.');
      status.textContent=`${p.pages.length} screens valid (${p.composition==='combined'?'primary + dispatches':'dispatches only'}). Estimated duration ${Math.ceil(p.end+1)} seconds (including final black screen and any initial bell).`;
      if(p.end+1>240)status.textContent+=' Exceeds the 240-second export limit.';
    } catch(e){status.textContent=e.message;}
  }
  mode.addEventListener('change',sync);composition.addEventListener('change',()=>{sync();if(composition.value!=='primary')check();});
  $('iw-sequence-example').addEventListener('click',()=>{if(raw.value.trim()){status.textContent='Clear the editor before loading the example; your text has not been overwritten.';return;}raw.value=sample;check();});
  $('iw-sequence-check').addEventListener('click',check);
  raw.addEventListener('input',()=>{status.textContent='';});
  api.build=(wrap,delay,bell)=>{
    if(mode.value!=='crisis'||composition.value==='primary')return null;
    const kind=composition.value;
    const primary=kind==='combined' ? createTransmission() : '';
    const entries=compose(kind,primary,raw.value,wrap,window.wireCrisis.settings().markings);
    return Object.assign(plan(entries,wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell),{silentGaps:$('iw-sequence-silent-gaps').checked,composition:kind});
  };
  // IW-023B.5: synchronized crisis timeline
  let previewFrame=null, previewStarted=0;
  const previewBox=$('iw-sequence-preview-box'), previewCanvas=$('iw-sequence-preview-canvas');
  const previewStatus=$('iw-sequence-preview-status');
  function stopSequencePreview(hide=true){
    if(previewFrame!==null)cancelAnimationFrame(previewFrame);
    previewFrame=null;
    if(hide)previewBox.hidden=true;
  }
  function makePlan(){
    const ctx=document.createElement('canvas').getContext('2d');
    window.wireCrisis.font(ctx);
    let delay=Number($('print-speed')?.value ?? 25);
    if(!Number.isFinite(delay)||delay<0)delay=25;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)delay=0;
    const priority=$('priority')?.value;
    const profile=$('iw-crisis-audio-profile')?.value;
    // Match video.js when the existing audioEnabled helper is available.
    const mechanical=typeof audioEnabled==='function' && audioEnabled() && delay>0 && profile!=='silent';
    const bell=mechanical && ['FLASH','URGENT','PRIORITY'].includes(priority)?3:0;
    return api.build(t=>wrapCanvasLines(ctx,t,1240),delay,bell);
  }
  $('iw-sequence-preview').addEventListener('click',()=>{
    stopSequencePreview();
    try{
      const p=makePlan();if(!p)throw new Error('Select a sequential or combined composition in Crisis Mode first.');
      const total=p.end+1;if(total>240)throw new Error('Sequence exceeds 240 seconds. Shorten it or choose a faster speed.');
      const ctx=previewCanvas.getContext('2d');
      const config=window.wireCrisis.settings();
      previewBox.hidden=false;previewStarted=performance.now();
      function tick(now){
        previewFrame=null;
        const elapsed=Math.max(0,(now-previewStarted)/1000);config.elapsed=elapsed;
        const f=api.frame(p,elapsed);
        if(f.black){ctx.fillStyle='#000';ctx.fillRect(0,0,1440,1080);}
        else window.wireCrisis.draw(ctx,f.text,1440,1080,config);
        previewStatus.textContent=elapsed>=total?'PREVIEW COMPLETE (SILENT)':`SILENT PREVIEW — SCREEN ${Math.min(f.index+1,p.pages.length)} / ${p.pages.length} — ${Math.floor(elapsed)} / ${Math.ceil(total)} SEC`;
        if(elapsed<total)previewFrame=requestAnimationFrame(tick);
      }
      tick(previewStarted);
    }catch(e){status.textContent=e.message;}
  });
  $('iw-sequence-stop').addEventListener('click',()=>stopSequencePreview());
  $('iw-sequence-export-text').addEventListener('click',()=>{
    try{
      const entries=parse(raw.value);
      const config=window.wireCrisis.settings();
      const texts=entries.map(d=>cleanForScreen(d.text,config.markings));
      if(composition.value==='combined')texts.unshift(cleanForScreen(createTransmission(),config.markings));
      const header=config.markings?.length ? config.markings.join(' / ')+'\n\n' : '';
      const body=header+texts.join('\n\n---\n\n')+'\n\nIMPERIA WIRE — FICTIONAL ROLEPLAY TRANSMISSION\n';
      const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='imperia-wire-crisis-sequence.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){status.textContent=e.message;}
  });
  ['iw-crisis-mode','iw-sequence-composition','iw-sequence-text','iw-sequence-hold','iw-sequence-gap','print-speed','priority','iw-crisis-intensity','iw-crisis-audio-profile','audio-enabled','iw-crisis-scan','iw-crisis-noise','iw-crisis-tracking','iw-crisis-glow','iw-crisis-vignette','iw-crisis-drop','agency','custom-agency','date','origin','headline','message','transmission-format','classification','iw020-level','iw020-caveat','transmission-sender','transmission-recipient','transmission-reference','stamp-enabled','stamp-selection','secondary-stamp','tertiary-stamp','custom-stamp','secondary-stamp-custom','tertiary-stamp-custom'].forEach(id=>{
    const el=$(id);el?.addEventListener('change',()=>stopSequencePreview());el?.addEventListener('input',()=>stopSequencePreview());
  });
  $('record-video')?.addEventListener('click',()=>stopSequencePreview(),true);
  $('transmit')?.addEventListener('click',()=>stopSequencePreview(),true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSequencePreview();});

  sync();
})();
