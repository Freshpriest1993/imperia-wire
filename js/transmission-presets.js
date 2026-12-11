// ROTWORKS Software — IMPERIA WIRE / IW-019
// Built-in presentation presets. No external dependencies or changes to renderers.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const P = [
    ['white-house','White House Communiqué','WHITE HOUSE SITUATION ROOM','WASHINGTON','ROUTINE','spec-white-house','normal','paper'],
    ['nsc','NSC Memorandum','NATIONAL SECURITY COUNCIL','WASHINGTON','PRIORITY','spec-nsc','slow','paper'],
    ['cia','CIA Intelligence Bulletin','CENTRAL INTELLIGENCE AGENCY','LANGLEY','PRIORITY','spec-cia','normal','paper'],
    ['tass','Soviet TASS Bulletin','TASS','MOSCOW','ROUTINE','spec-tass','normal','paper'],
    ['kgb','KGB Intelligence Report','COMMITTEE FOR STATE SECURITY (KGB)','MOSCOW','PRIORITY','spec-kgb','slow','paper'],
    ['nato','NATO Communiqué','NORTH ATLANTIC TREATY ORGANIZATION','BRUSSELS','ROUTINE','inst-nato','normal','paper'],
    ['un','United Nations Dispatch','UNITED NATIONS','NEW YORK','ROUTINE','inst-un','normal','paper'],
    ['military','Military Situation Report',null,null,'URGENT',null,'fast','terminal'],
    ['diplomatic','Diplomatic Cable',null,null,'PRIORITY',null,'normal','paper'],
    ['flash','Emergency FLASH',null,null,'FLASH',null,'fast','terminal'],
    ['breaking','Breaking News',null,null,'URGENT',null,'fast','paper'],
    ['economic','Economic Bulletin',null,null,'ROUTINE',null,'normal','paper'],
    ['xinhua','Xinhua News Bulletin','XINHUA','PEKING','ROUTINE','spec-xinhua','normal','paper'],
    ['nam','Non-Aligned Movement Dispatch','NON-ALIGNED MOVEMENT',null,'ROUTINE','spec-nam','normal','paper']
  ].map(([id,label,agency,origin,priority,emblem,speed,theme]) => ({id,label,agency,origin,priority,emblem,speed,theme}));
  const agency = $('agency'), priority = $('priority');
  if (!agency || !priority || $('iw019-presets')) return;
  const box = document.createElement('div');
  box.id = 'iw019-presets';
  box.style.cssText = 'border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0';
  box.innerHTML = `<p style="font-weight:bold;margin-top:0">TRANSMISSION PRESETS // IW-019</p>
    <label for="iw019-choice">TRANSMISSION PROFILE</label>
    <select id="iw019-choice"><option value="">SELECT A PROFILE</option></select>
    <p id="iw019-detail" style="font-size:11px;overflow-wrap:anywhere"></p>
    <label><input type="checkbox" id="iw019-emblem" checked style="width:auto;margin-right:8px">LOAD MATCHING EMBLEM</label>
    <button type="button" id="iw019-apply" disabled>APPLY TRANSMISSION PROFILE</button>
    <p id="iw019-status" role="status" aria-live="polite" style="font-size:11px;overflow-wrap:anywhere"></p>
    <p style="font-size:11px">Apply while idle. Preserves date, headline, message and custom soundtrack. All settings remain editable. Fictional roleplay only.</p>`;
  (document.querySelector('label[for="agency"]') || agency).before(box);
  const choice = $('iw019-choice'), btn = $('iw019-apply'), status = $('iw019-status');
  P.forEach(p => choice.add(new Option(p.label, p.id)));
  const norm = s => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const findOption = (el, names) => Array.from(el.options || []).find(o => !o.disabled && names.some(n => norm(o.value) === norm(n) || norm(o.text) === norm(n)));
  const notify = el => { el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); };
  function agencyOption(name) {
    if (agency.tagName !== 'SELECT') return null;
    let option = findOption(agency,[name]);
    if (!option) { option = new Option(name,name); agency.add(option); }
    return option;
  }
  // Register named agencies up front so profile values remain selectable afterwards.
  P.filter(p=>p.agency).forEach(p=>agencyOption(p.agency));
  function setValue(el, value, add=false) {
    if (!el || el.disabled || el.readOnly || value == null) return false;
    if (el.tagName === 'SELECT') {
      const option = add ? agencyOption(value) : findOption(el,[value]);
      if (!option) return false;
      el.value = option.value;
    } else if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') el.value = value;
    else return false;
    notify(el); return true;
  }
  function selectKnown(el, names) {
    if (!el || el.disabled || el.tagName !== 'SELECT') return false;
    const option = findOption(el,names);
    if (!option) return false;
    el.value = option.value; notify(el); return true;
  }
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  async function waitUntil(fn,ms=3500) {
    const end = Date.now()+ms;
    while (Date.now()<end) { const v=fn(); if(v) return v; await wait(60); }
    return fn();
  }
  async function loadEmblem(id) {
    // Use the existing library's validation, attribution and upload pipeline.
    const region=$('emblem-library-region'), search=$('emblem-library-search'), select=$('emblem-library-choice'), apply=$('emblem-library-apply');
    if (!region || !search || !select || !apply) return 'Emblem library unavailable; current emblem unchanged.';
    const ready=await waitUntil(()=>Array.from(region.options).length>1);
    if (!ready) return 'Emblem catalog not ready; current emblem unchanged.';
    region.value=''; region.dispatchEvent(new Event('change',{bubbles:true}));
    search.value=''; search.dispatchEvent(new Event('input',{bubbles:true}));
    if (!Array.from(select.options).some(o=>o.value===id)) return 'Matching emblem missing; current emblem unchanged.';
    select.value=id; select.dispatchEvent(new Event('change',{bubbles:true}));
    if (apply.disabled) return 'Matching emblem unavailable or under review; current emblem unchanged.';
    apply.click();
    const libStatus=$('emblem-library-status');
    const done=await waitUntil(()=>libStatus && libStatus.textContent && !/LOADING LOCAL EMBLEM/i.test(libStatus.textContent) ? libStatus.textContent : null,8000);
    if (!done) return 'Emblem request still pending; check library status.';
    if (!/Sent to emblem renderer/i.test(done)) return 'Emblem library: '+done;
    const enabled=$('emblem-enabled');
    if (enabled && enabled.type==='checkbox' && !enabled.disabled && !enabled.checked) { enabled.checked=true; notify(enabled); }
    return 'Matching emblem sent to renderer; check preview and artwork credits.';
  }
  let busy=false;
  const current=()=>P.find(p=>p.id===choice.value);
  function update() {
    const p=current(); btn.disabled=busy||!p;
    $('iw019-detail').textContent=p ? `${p.agency || 'Keep current agency'} | ${p.origin || 'Keep current dateline'} | ${p.priority}${p.emblem?' | Matching library emblem available if installed':' | Keep current emblem'}` : '';
    $('iw019-emblem').disabled=busy||!p?.emblem;
  }
  choice.addEventListener('change',update);
  btn.addEventListener('click',async()=>{
    const p=current(); if (!p || busy) return;
    busy=true; choice.disabled=true; update(); status.textContent='APPLYING PROFILE...';
    const notes=[];
    try {
      if (p.agency && !setValue(agency,p.agency,true)) notes.push('Agency unchanged');
      if (p.origin && !setValue($('origin'),p.origin)) notes.push('Dateline unchanged');
      if (!setValue(priority,p.priority)) {
        if (p.priority==='PRIORITY' && setValue(priority,'URGENT')) notes.push('PRIORITY unavailable; used URGENT');
        else notes.push('Priority unchanged');
      }
      const speeds={slow:['slow','slow speed','slow typing'],normal:['normal','medium','standard','normal speed'],fast:['fast','fast speed','fast typing']};
      if (!selectKnown($('print-speed'),speeds[p.speed])) notes.push('Typing speed retained (no matching named option)');
      const theme=$('theme')||$('paper-theme')||$('visual-theme');
      const themes={paper:['paper','classic paper','aged paper','cream paper','classic'],terminal:['terminal','green terminal','green phosphor','crt']};
      if (!selectKnown(theme,themes[p.theme])) notes.push('Visual theme retained');
      const audio=$('audio-enabled');
      if (audio?.type==='checkbox' && !audio.disabled) { if (!audio.checked) { audio.checked=true; notify(audio); } }
      else notes.push('Audio setting retained');
      if (p.emblem && $('iw019-emblem').checked) notes.push(await loadEmblem(p.emblem));
      else notes.push('Current emblem retained');
      status.textContent='PROFILE APPLIED — '+p.label+'. '+notes.join('. ')+'.';
    } catch(error) { status.textContent='Profile partially applied: '+error.message+'. Check settings before recording.'; }
    finally { busy=false; choice.disabled=false; update(); }
  });
  update();
})();
