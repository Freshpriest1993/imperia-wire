// ROTWORKS Software — IMPERIA WIRE / IW-021
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const fields=`transmission-format agency custom-agency date origin priority headline message classification transmission-sender transmission-recipient transmission-reference audio-enabled audio-volume print-speed letterhead-preset letterhead-title letterhead-subtitle wire-font-family wire-font-size wire-character-spacing wire-line-spacing wire-font-bold wire-paper-margin wire-document-spacing paper-style paper-aging ink-style paper-perforated stamp-enabled stamp-selection custom-stamp secondary-stamp secondary-stamp-custom tertiary-stamp tertiary-stamp-custom emblem-enabled emblem-size emblem-position emblem-style iw020-level iw020-caveat iw-crisis-mode iw-eam-scene iw-crisis-scan iw-crisis-intensity iw-crisis-noise iw-crisis-tracking iw-crisis-glow iw-crisis-vignette iw-crisis-drop iw-crisis-music iw-crisis-audio-profile iw-crisis-radio iw-crisis-hum iw-crisis-audio-drop iw-sequence-enabled iw-sequence-composition iw-sequence-text iw-sequence-hold iw-sequence-gap iw-sequence-silent-gaps iw-export-resolution iw-export-aspect iw-export-fps iw-export-quality soundtrack-volume soundtrack-loop soundtrack-fade-in soundtrack-fade-out cinematic-intro cinematic-outro`.split(' ');
  const terminalDefaults=window.wireEamTerminal.defaults;
  fields.push(...Object.keys(terminalDefaults));
  const MAX_AUDIO=25*1024*1024, MAX_JSON=40*1024*1024;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const plain=o=>o!==null && typeof o==='object' && !Array.isArray(o);
  const notify=e=>{e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));};
  const readData=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Cannot read local asset.'));r.readAsDataURL(file);});
  function decode(s,max){if(typeof s!=='string'||s.length>Math.ceil(max/3)*4+4||!s.length||s.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('Invalid embedded asset.');const b=atob(s);if(b.length>max)throw Error('Embedded asset exceeds size limit.');return Uint8Array.from(b,c=>c.charCodeAt(0));}
  function validate(p){
    if(!plain(p)||p.format!=='imperia-wire-project'||p.version!==1||!plain(p.settings))throw Error('Not a supported Imperia Wire project (version 1).');
    const settings={};const skipped=[];
    for(const id of fields){if(!own(p.settings,id))continue;const v=p.settings[id],e=$(id);if(!e){skipped.push(id);continue;}
      if(e.type==='checkbox'){if(typeof v!=='boolean')throw Error('Invalid checkbox: '+id);}
      else {if(typeof v!=='string'||v.length>12000)throw Error('Invalid value: '+id);
        if(e.maxLength>=0&&v.length>e.maxLength)throw Error('Text too long: '+id);
        if(e.tagName==='SELECT'&&![...e.options].some(o=>o.value===v)){if(id==='agency'&&v.trim()&&v.length<=80&&!/[\r\n]/.test(v)){}else{skipped.push(id);continue;}}
        if(e.type==='range'&&(!v.trim()||!Number.isFinite(Number(v))||Number(v)<Number(e.min)||Number(v)>Number(e.max)))throw Error('Range out of bounds: '+id);
        if(e.type==='date'&&v){const d=new Date(v+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(d.valueOf())||d.toISOString().slice(0,10)!==v)throw Error('Invalid transmission date.');}}
      settings[id]=v;
    }
    // Older projects predate EAM. Clear any receiver settings from the open draft.
    settings['iw-crisis-mode'] ??= 'paper';
    settings['iw-eam-scene'] ??= 'radio';
    for(const [id,value] of Object.entries(terminalDefaults))settings[id] ??= value;
    // EAM-001 stored these two switches among the Crisis settings.
    if(settings['iw-crisis-mode']==='eam'){
      if(!own(p.settings,'iw-eam-glow') && settings['iw-crisis-glow']===false)settings['iw-eam-glow']='0';
      if(!own(p.settings,'iw-eam-scan') && settings['iw-crisis-scan']===false)settings['iw-eam-scan']='0';
    }
    for(const id of ['agency','date','origin','priority','headline','message'])if(!own(settings,id))throw Error('Project missing required field: '+id);
    let emblem=null;if(p.emblem!==null){if(typeof p.emblem!=='string'||!p.emblem.startsWith('data:image/png;base64,'))throw Error('Invalid emblem format.');const b=decode(p.emblem.slice(22),5*1024*1024);if(b.length<24||![137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))throw Error('Invalid PNG signature.');const d=new DataView(b.buffer);if(!d.getUint32(16)||!d.getUint32(20)||d.getUint32(16)>1024||d.getUint32(20)>1024)throw Error('Emblem dimensions exceed limit.');emblem=p.emblem;}
    let audio=null;if(p.soundtrack!==null){const a=p.soundtrack;if(!plain(a)||typeof a.name!=='string'||a.name.length>255||/[\\/\x00-\x1f]/.test(a.name)||!/\.(mp3|wav|ogg)$/i.test(a.name))throw Error('Invalid soundtrack filename.');const b=decode(a.base64,MAX_AUDIO);const mime={mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg'}[a.name.split('.').pop().toLowerCase()];audio=new File([b],a.name,{type:mime});}
    const offset=p.soundtrackStart;if(!Number.isFinite(offset)||offset<0||offset>86400)throw Error('Invalid soundtrack offset.');
    return {settings,emblem,audio,offset,skipped};
  }
  if(!$('agency')||!$('message')||!window.wireEmblem?.snapshot||!window.wireEmblem?.restore||$('iw-project-panel'))return;
  const panel=document.createElement('details');panel.id='iw-project-panel';panel.className='wire-section';panel.open=true;
  panel.innerHTML=`<summary>TRANSMISSION PROJECTS // IW-021</summary><div class="wire-section-content" style="padding:12px"><label for="iw-project-name">PROJECT NAME</label><input id="iw-project-name" maxlength="80" placeholder="IRAN CRISIS"><label><input id="iw-project-audio" type="checkbox" checked style="width:auto"> EMBED CURRENT SOUNDTRACK (UP TO 25 MiB)</label><button type="button" id="iw-project-save">SAVE PROJECT (.JSON)</button><label for="iw-project-file">OPEN PROJECT FILE</label><input type="file" id="iw-project-file" accept=".json,application/json"><button type="button" id="iw-project-load">LOAD PROJECT</button><p id="iw-project-status" role="status" style="font-size:12px;overflow-wrap:anywhere"></p><p style="font-size:11px">Portable, local files. Includes message, settings, sequence and emblem. Optional soundtrack increases file size. Loading replaces the current draft; save it first. Project files are not encrypted. Retain artwork and audio rights when sharing.</p></div>`;
  const anchor=document.querySelector('label[for="agency"]')||$('agency');anchor.before(panel);
  const status=$('iw-project-status');let busy=false;
  const idle=()=>!busy&&!$('record-video')?.disabled&&!/CANCEL RECORDING/i.test($('record-video')?.textContent||'')&&!$('iw019-choice')?.disabled;
  function capture(){const s={};for(const id of fields){const e=$(id);if(e)s[id]=e.type==='checkbox'?e.checked:e.value;}return s;}
  function apply(settings){
    // Refresh controlling selects first; their listeners can reset dependent fields.
    const parents=['transmission-format','agency','letterhead-preset','iw-crisis-mode','iw-sequence-enabled','iw-sequence-composition'];
    function set(id){const e=$(id),v=settings[id];if(!e||!own(settings,id))return;if(e.type==='checkbox')e.checked=v;else{if(id==='agency'&&e.tagName==='SELECT'&&![...e.options].some(o=>o.value===v))e.add(new Option(v,v));e.value=v;}notify(e);}
    parents.forEach(set);fields.filter(id=>!parents.includes(id)&&!['iw020-level','iw020-caveat','message'].includes(id)).forEach(set);
    set('message');set('iw020-level');set('iw020-caveat');
  }
  async function checkMedia(p){
    if(p.emblem){const image=new Image();image.src=p.emblem;await image.decode();}
    if(p.audio){const url=URL.createObjectURL(p.audio),a=new Audio();try{await new Promise((ok,bad)=>{const timeout=setTimeout(()=>bad(Error('Soundtrack metadata timed out.')),10000);a.onloadedmetadata=()=>{clearTimeout(timeout);ok();};a.onerror=()=>{clearTimeout(timeout);bad(Error('Cannot decode soundtrack.'));};a.preload='metadata';a.src=url;});}finally{a.removeAttribute('src');a.load();URL.revokeObjectURL(url);}}
  }
  async function restoreAudio(file,offset){const e=$('soundtrack-file');if(!e){if(file)throw Error('Soundtrack controls unavailable.');return;}const t=new DataTransfer();if(file)t.items.add(file);e.files=t.files;notify(e);if(!file)return;const limit=Date.now()+10000;while(Date.now()<limit){if(!e.files.length)throw Error('Soundtrack rejected by renderer.');if(($('soundtrack-status')?.textContent||'').startsWith('SOUNDTRACK LOADED')){const start=$('soundtrack-start');if(start){start.value=String(Math.min(offset,Number(start.max)));notify(start);}return;}await new Promise(r=>setTimeout(r,50));}throw Error('Soundtrack did not finish loading.');}
  function download(p){const blob=new Blob([JSON.stringify(p,null,2)],{type:'application/json'});if(blob.size>MAX_JSON)throw Error('Project exceeds 40 MiB. Save without soundtrack.');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(p.name.replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'imperia-wire-project')+'.iw-project.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  async function run(fn){if(!idle()){status.textContent='Finish recording or applying a preset first.';return;}busy=true;const buttons=[$('iw-project-save'),$('iw-project-load')];buttons.forEach(b=>b.disabled=true);try{await fn();}catch(e){status.textContent='PROJECT ERROR: '+e.message;}finally{busy=false;buttons.forEach(b=>b.disabled=false);}}
  $('iw-project-save').addEventListener('click',()=>run(async()=>{const name=$('iw-project-name').value.trim()||'Imperia Wire Project';const settings=capture(),emblem=window.wireEmblem.snapshot();const file=$('soundtrack-file')?.files[0];let soundtrack=null;const offset=Number($('soundtrack-start')?.value||0);if(file&&$('iw-project-audio').checked){if(file.size>MAX_AUDIO)throw Error('Soundtrack exceeds 25 MiB.');const data=await readData(file);soundtrack={name:file.name,base64:data.slice(data.indexOf(',')+1)};}
    const p={format:'imperia-wire-project',version:1,name,savedAt:new Date().toISOString(),settings,emblem,soundtrack,soundtrackStart:soundtrack?offset:0};validate(p);download(p);status.textContent='PROJECT SAVED — '+name+(file&&!soundtrack?' (soundtrack omitted).':'.');}));
  $('iw-project-load').addEventListener('click',()=>run(async()=>{const file=$('iw-project-file').files[0];if(!file)throw Error('Choose a project file first.');if(file.size>MAX_JSON)throw Error('Project exceeds 40 MiB.');const p=JSON.parse(await file.text());const v=validate(p);await checkMedia(v);if(!confirm('Replace the current transmission with this project? Save any unsaved draft first.')){status.textContent='Load cancelled.';return;}
    if($('record-video')?.disabled||/CANCEL RECORDING/i.test($('record-video')?.textContent||'')||$('iw019-choice')?.disabled)throw Error('Finish recording or applying a preset first.');
    const old={settings:capture(),emblem:window.wireEmblem.snapshot(),audio:$('soundtrack-file')?.files[0]||null,offset:Number($('soundtrack-start')?.value||0)};
    // Keep asynchronous asset loads from racing with user controls; do not change disabled state until after notifications.
    const main=panel.closest('main');const previousInert=main?.inert;if(main)main.inert=true;
    try{ $('stop-transmission')?.click();$('iw-sequence-stop')?.click();$('remove-emblem')?.click();apply(v.settings);await window.wireEmblem.restore(v.emblem);await restoreAudio(v.audio,v.offset);$('iw-project-name').value=typeof p.name==='string'?p.name.slice(0,80):'';status.textContent='PROJECT LOADED.'+(v.skipped.length?' Unsupported settings skipped: '+v.skipped.join(', '):'');}
    catch(e){try{apply(old.settings);await window.wireEmblem.restore(old.emblem);await restoreAudio(old.audio,old.offset);}catch(_){throw Error(e.message+'; rollback incomplete. Reopen a saved project.');}throw Error(e.message+'; previous draft restored.');}finally{if(main)main.inert=previousInert;}
  }));
})();
