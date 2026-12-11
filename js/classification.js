// ROTWORKS Software — IMPERIA WIRE / IW-020
// Explicit, reversible message-body markings; no renderer or export monkeypatches.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const message = $('message');
  if (!message || message.tagName !== 'TEXTAREA' || $('iw020-classification')) return;
  const levels = ['', 'UNCLASSIFIED', 'CONFIDENTIAL', 'SECRET', 'TOP SECRET', 'TOP SECRET / SENSITIVE'];
  const caveats = ['', 'NODIS', 'EXDIS', 'EYES ONLY'];
  const box = document.createElement('div');
  box.id = 'iw020-classification';
  box.style.cssText = 'border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0';
  box.innerHTML = `<p style="font-weight:bold;margin-top:0">SECURITY MARKINGS // IW-020</p>
    <label for="iw020-level">CLASSIFICATION</label><select id="iw020-level"></select>
    <label for="iw020-caveat">DISTRIBUTION / HANDLING</label><select id="iw020-caveat"></select>
    <p id="iw020-preview" style="font-size:12px;overflow-wrap:anywhere"></p>
    <button type="button" id="iw020-apply">APPLY SECURITY MARKINGS</button>
    <button type="button" id="iw020-clear">REMOVE SECURITY MARKINGS</button>
    <p id="iw020-status" role="status" aria-live="polite" style="font-size:11px;overflow-wrap:anywhere"></p>
    <p style="font-size:11px">Fictional roleplay markings only. Apply while idle. Markings are included at the beginning and end of the editable message, not separate page stamps. They do not encrypt or restrict access.</p>`;
  (document.querySelector('label[for="message"]') || message).before(box);
  const level = $('iw020-level'), caveat = $('iw020-caveat'), status = $('iw020-status');
  const clear = $('iw020-clear'), apply = $('iw020-apply');
  levels.forEach(v => level.add(new Option(v || 'NONE',v)));
  caveats.forEach(v => caveat.add(new Option(v || 'NONE',v)));
  const opening = text => `=== ${text} // FICTIONAL ROLEPLAY ===\n\n`;
  const closing = text => `\n\n=== END ${text} // FICTIONAL ROLEPLAY ===`;
  const variants = levels.flatMap(l => caveats.map(c => ({l,c,text:[l,c].filter(Boolean).join(' // ')}))).filter(v=>v.text);
  function unpack(value) {
    for (const v of variants) {
      const start = opening(v.text), end = closing(v.text);
      if (value.length >= start.length + end.length && value.startsWith(start) && value.endsWith(end)) {
        return {...v, body:value.slice(start.length, value.length-end.length)};
      }
    }
    return {l:'',c:'',text:'',body:value};
  }
  function damaged(value) {
    // Do not layer marks on top of a manually edited or partially deleted pair.
    return /^=== [^\n]*\/\/ FICTIONAL ROLEPLAY ===/m.test(value);
  }
  function preview() {
    const text = [level.value,caveat.value].filter(Boolean).join(' // ');
    $('iw020-preview').textContent = text ? `MARKING: ${text}` : 'MARKING: NONE';
  }
  let lastValue;
  function sync() {
    lastValue=message.value;
    const current = unpack(message.value);
    level.value=current.l; caveat.value=current.c;
    clear.disabled=!current.text;
    preview();
  }
  function write(remove) {
    if (message.disabled || message.readOnly) {status.textContent='Message is locked. Try again when idle.'; return;}
    const current = unpack(message.value);
    if (!current.text && damaged(message.value)) {
      status.textContent='Existing marking lines appear manually edited. Remove or repair those lines manually before applying.'; return;
    }
    const text = remove ? '' : [level.value,caveat.value].filter(Boolean).join(' // ');
    const next = text ? opening(text)+current.body+closing(text) : current.body;
    if (message.maxLength >= 0 && next.length > message.maxLength) {
      status.textContent='Markings would exceed the message length limit. Shorten the message first. Nothing changed.'; return;
    }
    if (next !== message.value) {
      message.value=next;
      // Existing listeners handle live preview and normal export data collection.
      message.dispatchEvent(new Event('input',{bubbles:true}));
      message.dispatchEvent(new Event('change',{bubbles:true}));
    }
    sync();
    status.textContent=text ? `APPLIED: ${text}. Check preview before recording.` : 'Security markings removed; message body preserved.';
  }
  level.addEventListener('change',preview);
  caveat.addEventListener('change',preview);
  apply.addEventListener('click',()=>write(false));
  clear.addEventListener('click',()=>write(true));
  message.addEventListener('input',()=>{sync(); status.textContent='';});
  message.addEventListener('change',()=>{if (lastValue !== message.value) sync();});
  // Template loads may set textarea.value without firing input; resync when returning to controls.
  box.addEventListener('focusin',e=>{if (!box.contains(e.relatedTarget) && lastValue !== message.value) sync();});
  sync();
})();
