// ROTWORKS Software — IMPERIA WIRE / IW-023 historical visual themes
// Uses the existing shared appearance controls; no changes to renderers.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if ($('iw023-themes')) return;
  const ids = ['paper-style','paper-aging','ink-style','paper-perforated','wire-font-family','wire-font-size','wire-character-spacing','wire-line-spacing','wire-font-bold','wire-paper-margin','wire-document-spacing'];
  const controls = ids.map($);
  const anchor = document.querySelector('label[for="paper-style"]') || $('paper-style');
  if (!anchor || controls.some(c => !c) || !window.wireAppearance) {
    console.warn('IW-023: Shared appearance controls not available. No settings changed.'); return;
  }
  const profiles = [
    ['classic','Classic Cold War Wire','cream','light','black',true,'classic','100','0','100',false,'standard','standard'],
    ['diplomatic','Diplomatic Correspondence','white','none','black',false,'formal','100','0','125',false,'wide','spacious'],
    ['intelligence','Intelligence Memorandum','cream','light','black',false,'classic','100','0.025','100',false,'standard','standard'],
    ['military','Military Field Dispatch','grey','light','black',true,'military','100','0','85',true,'compact','compact'],
    ['news','International News Wire','white','none','blue',true,'classic','100','0','100',false,'compact','compact'],
    ['archive','Declassified Archive','yellow','archival','faded',false,'classic','100','0.025','100',false,'standard','standard'],
    ['terminal','Electronic Teleprinter','grey','none','blue',true,'electronic','100','0.05','100',false,'standard','standard'],
    ['emergency','Emergency Flash Dispatch','cream','none','black',true,'military','115','0','100',true,'compact','compact']
  ];
  const box = document.createElement('div'); box.id='iw023-themes';
  box.style.cssText='border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0';
  box.innerHTML=`<p style="font-weight:bold;margin-top:0">HISTORICAL VISUAL THEMES // IW-023</p>
    <label for="iw023-select">DOCUMENT THEME</label><select id="iw023-select"><option value="">Custom / choose a theme</option></select>
    <button type="button" id="iw023-apply">APPLY VISUAL THEME</button>
    <button type="button" id="iw023-undo" disabled>UNDO LAST THEME CHANGE</button>
    <p id="iw023-status" role="status" aria-live="polite" style="font-size:11px;overflow-wrap:anywhere"></p>
    <p style="font-size:11px">Period-inspired styles for paper and typography. Apply while idle. Message, letterhead, emblem, security markings and audio are unchanged. All appearance controls remain editable.</p>`;
  anchor.before(box);
  const select=$('iw023-select'), apply=$('iw023-apply'), undo=$('iw023-undo'), status=$('iw023-status');
  profiles.forEach(p=>select.add(new Option(p[1],p[0])));
  const read=()=>controls.map(c=>c.type==='checkbox'?c.checked:c.value);
  const same=(a,b)=>a.every((v,i)=>v===b[i]);
  const busy=()=>controls.some(c=>c.disabled)||$('record-video')?.disabled===true;
  let previous=null, applying=false;
  function supported(values){
    return controls.every((c,i)=>c.type==='checkbox'?typeof values[i]==='boolean':c.tagName==='SELECT'&&Array.from(c.options).some(o=>o.value===values[i]&&!o.disabled));
  }
  function sync(){const current=read(); select.value=profiles.find(p=>same(p.slice(2),current))?.[0]||'';}
  function write(values){
    applying=true;
    try {
      const changed=[];
      controls.forEach((c,i)=>{const current=c.type==='checkbox'?c.checked:c.value; if(current===values[i])return; if(c.type==='checkbox')c.checked=values[i];else c.value=values[i];changed.push(c);});
      changed.forEach(c=>c.dispatchEvent(new Event('change',{bubbles:true})));
    } finally {applying=false;sync();}
  }
  apply.addEventListener('click',()=>{
    if(busy()){status.textContent='Appearance locked. Apply when recording is finished.';return;}
    const p=profiles.find(p=>p[0]===select.value); if(!p){status.textContent='Select a theme first.';return;}
    const values=p.slice(2); if(!supported(values)){status.textContent='This build lacks a required appearance option. No settings changed.';return;}
    const current=read(); if(same(current,values)){status.textContent='Theme already applied.';return;}
    previous=current;write(values);undo.disabled=false;status.textContent=`APPLIED: ${p[1]}. Check preview and export.`;
  });
  undo.addEventListener('click',()=>{
    if(busy()){status.textContent='Appearance locked. Undo when recording is finished.';return;}
    if(!previous||!supported(previous)){status.textContent='Previous appearance unavailable.';return;}
    write(previous);previous=null;undo.disabled=true;status.textContent='Previous appearance restored.';
  });
  controls.forEach(c=>c.addEventListener('change',()=>{if(!applying){sync();status.textContent='Appearance updated manually.';}}));
  sync();
})();
