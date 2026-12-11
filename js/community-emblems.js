// ROTWORKS Software — IMPERIA WIRE / IW-026
// Portable, local-only community emblem packs. Never modifies official catalog assets.
(() => {
  'use strict';
  const $=id=>document.getElementById(id), api=window.wireEmblemLibrary;
  // IW-026A: show startup failures rather than silently returning.
  if($('iw026-panel'))return;
  if(!api || !$('emblem-library')) {
    const note=document.createElement('p');
    note.id='iw026-startup-error'; note.setAttribute('role','alert');
    note.textContent='IW-026: community emblem integration unavailable. Check that the local server is serving the updated emblems.js.';
    note.style.cssText='color:#df8680;border:1px solid #80504c;padding:10px;';
    ($('emblem-library') || $('emblem-file'))?.after(note);
    console.error(note.textContent);
    return;
  }
  console.info('IMPERIA WIRE: IW-026A community emblem module initializing.');
  const MiB=1024*1024, MAX_IMAGE=1*MiB, MAX_FILE=12*MiB, MAX_TOTAL=40*MiB, MAX_PACKS=20, MAX_ENTRIES=40;
  const prefix='data:image/png;base64,', uid=()=>crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const bytes=o=>new Blob([JSON.stringify(o)]).size;
  const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
  function field(v,n,label,required=false){if(typeof v!=='string'||v.length>n||/[\u0000-\u001f\u007f]/.test(v)||required&&!v.trim())throw Error('Invalid '+label);return v.trim();}
  function png(data){if(typeof data!=='string'||!data.startsWith(prefix)||data.length>prefix.length+Math.ceil(MAX_IMAGE/3)*4)throw Error('Emblem must be a PNG up to 1 MiB.');const s=data.slice(prefix.length);if(!s.length||s.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('Invalid PNG data.');const raw=atob(s);if(raw.length<33||raw.length>MAX_IMAGE)throw Error('Invalid PNG size.');const b=Uint8Array.from(raw,c=>c.charCodeAt(0));if(![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((v,i)=>b[i]===v))throw Error('Invalid PNG header.');const d=new DataView(b.buffer),w=d.getUint32(16),h=d.getUint32(20);if(!w||!h||w>512||h>512)throw Error('PNG dimensions exceed 512 × 512.');return new Blob([b],{type:'image/png'});}
  async function verifyImage(data){const blob=png(data),url=URL.createObjectURL(blob);try{const i=new Image();i.src=url;await i.decode();if(!i.naturalWidth||!i.naturalHeight||i.naturalWidth>512||i.naturalHeight>512)throw Error('Invalid image dimensions.');}finally{URL.revokeObjectURL(url);}}
  function entry(e){if(!plain(e))throw Error('Invalid emblem entry.');return {id:uid(),name:field(e.name,80,'emblem name',true),nation:field(e.nation,80,'nation / organization',true),agency:field(e.agency??'',80,'agency'),author:field(e.author,120,'artist / source',true),license:field(e.license,160,'license / permission',true),data:e.data};}
  async function validate(p){if(!plain(p)||p.format!=='imperia-wire-emblem-pack'||p.version!==1||!Array.isArray(p.entries)||!p.entries.length||p.entries.length>MAX_ENTRIES)throw Error('Unsupported pack or invalid entry count (1–40).');const result={format:p.format,version:1,id:uid(),name:field(p.name,80,'pack name',true),entries:[]};for(const raw of p.entries){const e=entry(raw);await verifyImage(e.data);result.entries.push(e);}if(bytes(result)>MAX_FILE)throw Error('Pack exceeds 12 MiB.');return result;}
  async function normalize(file){if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*MiB)throw Error('Choose PNG, JPEG or WebP (up to 5 MiB).');const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();const w=image.naturalWidth,h=image.naturalHeight;if(!w||!h||w*h>25000000)throw Error('Image exceeds 25 megapixels.');const scale=Math.min(1,512/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));c.getContext('2d').drawImage(image,0,0,c.width,c.height);const data=c.toDataURL('image/png');png(data);return data;}finally{URL.revokeObjectURL(url);}}
  const panel=document.createElement('details');panel.id='iw026-panel';panel.className='wire-section';panel.open=true;panel.innerHTML=`<summary>COMMUNITY EMBLEM PACKS // IW-026</summary><div class="wire-section-content" style="padding:12px">
  <p style="font-size:11px">Create fictional nations, ministries, intelligence agencies and other player-made insignia. Packs are stored in this browser; export backups to share. Add only artwork you have permission to redistribute.</p>
  <label for="iw026-name">NEW PACK NAME</label><input id="iw026-name" maxlength="80" placeholder="Example: IMPERIA 1970 — CUSTOM AGENCIES"><button type="button" id="iw026-create">CREATE PACK</button>
  <label for="iw026-pack">YOUR PACKS</label><select id="iw026-pack"></select>
  <label for="iw026-emblem">EMBLEMS IN SELECTED PACK</label><select id="iw026-emblem"></select>
  <label for="iw026-entry-name">EMBLEM NAME</label><input id="iw026-entry-name" maxlength="80">
  <label for="iw026-nation">NATION / ORGANIZATION</label><input id="iw026-nation" maxlength="80">
  <label for="iw026-agency">OPTIONAL AGENCY NAME</label><input id="iw026-agency" maxlength="80">
  <label for="iw026-author">ARTIST / SOURCE</label><input id="iw026-author" maxlength="120" placeholder="Your name or artwork source">
  <label for="iw026-license">LICENSE / PERMISSION</label><input id="iw026-license" maxlength="160" placeholder="Original artwork, shared with permission">
  <label for="iw026-image">EMBLEM IMAGE (PNG / JPEG / WEBP)</label><input id="iw026-image" type="file" accept="image/png,image/jpeg,image/webp">
  <button type="button" id="iw026-add">ADD EMBLEM TO PACK</button><button type="button" id="iw026-agency-apply">USE SELECTED EMBLEM'S AGENCY</button><button type="button" id="iw026-remove">REMOVE SELECTED EMBLEM</button>
  <button type="button" id="iw026-export">EXPORT PACK (.JSON)</button><button type="button" id="iw026-delete">DELETE SELECTED PACK</button>
  <label for="iw026-import-file">IMPORT COMMUNITY PACK</label><input id="iw026-import-file" type="file" accept=".json,application/json"><button type="button" id="iw026-import">IMPORT AS NEW PACK</button>
  <p id="iw026-status" role="status" aria-live="polite" style="font-size:12px;overflow-wrap:anywhere"></p><p style="font-size:11px">Limits: 20 packs, 40 emblems per pack, 12 MiB per pack, 40 MiB total. Images are normalized to 512px PNG. Imported packs never overwrite official emblems or existing packs.</p></div>`;
  $('emblem-library').after(panel);
  const status=$('iw026-status'), select=$('iw026-pack'), items=$('iw026-emblem');let packs=[],busy=false,db;
  const current=()=>packs.find(p=>p.id===select.value), currentEntry=()=>current()?.entries.find(e=>e.id===items.value);
  function openDB(){return new Promise((ok,bad)=>{const req=indexedDB.open('imperia-wire-community-emblems',1);req.onupgradeneeded=()=>req.result.createObjectStore('packs');req.onsuccess=()=>ok(req.result);req.onerror=()=>bad(req.error);req.onblocked=()=>bad(Error('Close other Imperia Wire tabs.'));});}
  function read(){return new Promise((ok,bad)=>{const r=db.transaction('packs','readonly').objectStore('packs').get('library');r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>bad(r.error);});}
  function write(next){if(next.length>MAX_PACKS||bytes(next)>MAX_TOTAL||next.some(p=>p.entries.length>MAX_ENTRIES||bytes(p)>MAX_FILE))throw Error('Community library or pack limit reached.');return new Promise((ok,bad)=>{const tx=db.transaction('packs','readwrite');tx.objectStore('packs').put(next,'library');tx.oncomplete=ok;tx.onabort=()=>bad(tx.error||Error('Storage write failed.'));tx.onerror=()=>bad(tx.error);});}
  function refreshItems(preferred=items.value){const p=current();items.replaceChildren(new Option('SELECT EMBLEM',''));p?.entries.forEach(e=>items.add(new Option(`${e.nation} — ${e.name}`,e.id)));items.value=preferred;if(!items.value&&p?.entries.length===1)items.value=p.entries[0].id;}
  function refresh(preferred=select.value){select.replaceChildren(new Option('SELECT PACK',''));packs.forEach(p=>select.add(new Option(`${p.name} (${p.entries.length})`,p.id)));select.value=preferred;if(!select.value&&packs.length===1)select.value=packs[0].id;refreshItems();api.setCommunityEntries(packs.flatMap(p=>p.entries.map(e=>({id:'community-'+p.id+'-'+e.id,region:'COMMUNITY — '+p.name,nation:e.nation,name:e.name,aliases:e.agency,years:'Community pack',author:e.author,license:e.license,community:true,data:e.data}))));}
  async function commit(next,id){await write(next);packs=next;refresh(id);}
  const controls=[...panel.querySelectorAll('button,input,select')];
  function run(fn){return async()=>{if(busy||!db)return;if($('record-video')?.disabled||/CANCEL RECORDING/i.test($('record-video')?.textContent||'')){status.textContent='Finish recording first.';return;}busy=true;controls.forEach(c=>c.disabled=true);try{await fn();}catch(e){status.textContent='PACK ERROR: '+e.message;}finally{busy=false;controls.forEach(c=>c.disabled=false);}};}
  function on(id,fn){$(id).addEventListener('click',run(fn));}
  select.addEventListener('change',()=>refreshItems(''));
  on('iw026-create',async()=>{const name=field($('iw026-name').value,80,'pack name',true),p={format:'imperia-wire-emblem-pack',version:1,id:uid(),name,entries:[]};await commit([...packs,p],p.id);$('iw026-name').value='';status.textContent='PACK CREATED — add an emblem.';});
  on('iw026-add',async()=>{const p=current();if(!p)throw Error('Create or select a pack first.');if(p.entries.length>=MAX_ENTRIES)throw Error('Pack is full.');const e=entry({name:$('iw026-entry-name').value,nation:$('iw026-nation').value,agency:$('iw026-agency').value,author:$('iw026-author').value,license:$('iw026-license').value,data:await normalize($('iw026-image').files[0])});const next=packs.map(x=>x===p?{...x,entries:[...x.entries,e]}:x);await commit(next,p.id);items.value=e.id;$('iw026-image').value='';status.textContent='EMBLEM SAVED — find it in the Global Historical Emblem Library.';});
  on('iw026-agency-apply',async()=>{const e=currentEntry();if(!e?.agency)throw Error('Select an emblem with an agency name.');const a=$('agency'),c=$('custom-agency');if(!a||!c||![...a.options].some(o=>o.value==='custom'))throw Error('Custom agency control unavailable.');a.value='custom';a.dispatchEvent(new Event('change',{bubbles:true}));c.value=e.agency;for(const type of ['input','change'])c.dispatchEvent(new Event(type,{bubbles:true}));status.textContent='CUSTOM AGENCY SET — '+e.agency+'. Load the emblem separately from the library.';});
  on('iw026-remove',async()=>{const p=current(),e=currentEntry();if(!e)throw Error('Select an emblem.');if(!confirm('Remove '+e.name+' from this pack?'))return;await commit(packs.map(x=>x===p?{...x,entries:x.entries.filter(y=>y!==e)}:x),p.id);status.textContent='EMBLEM REMOVED — current transmission image is unchanged.';});
  on('iw026-delete',async()=>{const p=current();if(!p)throw Error('Select a pack.');if(!confirm('Delete pack '+p.name+'? Export a backup first.'))return;await commit(packs.filter(x=>x!==p),'');status.textContent='PACK DELETED — official emblems and current transmission unchanged.';});
  on('iw026-export',async()=>{const p=current();if(!p?.entries.length)throw Error('Add an emblem before exporting.');const blob=new Blob([JSON.stringify(p)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(p.name.replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'community')+'.iw-emblems.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status.textContent='PACK EXPORTED — '+p.name;});
  on('iw026-import',async()=>{const f=$('iw026-import-file').files[0];if(!f||f.size>MAX_FILE)throw Error('Choose a pack JSON file up to 12 MiB.');if(packs.length>=MAX_PACKS)throw Error('Pack limit reached.');const p=await validate(JSON.parse(await f.text()));if(packs.some(x=>x.name===p.name)){const base=p.name.slice(0,65);let n=2;while(packs.some(x=>x.name===`${base} (${n})`))n++;p.name=`${base} (${n})`;}await commit([...packs,p],p.id);$('iw026-import-file').value='';status.textContent='IMPORTED — '+p.name+' ('+p.entries.length+' emblems).';});
  controls.forEach(c=>c.disabled=true);(async()=>{try{db=await openDB();packs=await read();refresh();status.textContent=`${packs.length} / ${MAX_PACKS} COMMUNITY PACKS`;controls.forEach(c=>c.disabled=false);}catch(e){status.textContent='COMMUNITY STORAGE UNAVAILABLE: '+e.message;}})();
})();
