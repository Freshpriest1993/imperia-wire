#!/usr/bin/env python3
"""IW-019 — built-in transmission profiles. Run from Imperia Wire repo root."""
import argparse
from pathlib import Path
import re
import tempfile
import shutil
import os

JS = '// ROTWORKS Software — IMPERIA WIRE / IW-019\n// Built-in presentation presets. No external dependencies or changes to renderers.\n(() => {\n  \'use strict\';\n  const $ = id => document.getElementById(id);\n  const P = [\n    [\'white-house\',\'White House Communiqué\',\'WHITE HOUSE SITUATION ROOM\',\'WASHINGTON\',\'ROUTINE\',\'spec-white-house\',\'normal\',\'paper\'],\n    [\'nsc\',\'NSC Memorandum\',\'NATIONAL SECURITY COUNCIL\',\'WASHINGTON\',\'PRIORITY\',\'spec-nsc\',\'slow\',\'paper\'],\n    [\'cia\',\'CIA Intelligence Bulletin\',\'CENTRAL INTELLIGENCE AGENCY\',\'LANGLEY\',\'PRIORITY\',\'spec-cia\',\'normal\',\'paper\'],\n    [\'tass\',\'Soviet TASS Bulletin\',\'TASS\',\'MOSCOW\',\'ROUTINE\',\'spec-tass\',\'normal\',\'paper\'],\n    [\'kgb\',\'KGB Intelligence Report\',\'COMMITTEE FOR STATE SECURITY (KGB)\',\'MOSCOW\',\'PRIORITY\',\'spec-kgb\',\'slow\',\'paper\'],\n    [\'nato\',\'NATO Communiqué\',\'NORTH ATLANTIC TREATY ORGANIZATION\',\'BRUSSELS\',\'ROUTINE\',\'inst-nato\',\'normal\',\'paper\'],\n    [\'un\',\'United Nations Dispatch\',\'UNITED NATIONS\',\'NEW YORK\',\'ROUTINE\',\'inst-un\',\'normal\',\'paper\'],\n    [\'military\',\'Military Situation Report\',null,null,\'URGENT\',null,\'fast\',\'terminal\'],\n    [\'diplomatic\',\'Diplomatic Cable\',null,null,\'PRIORITY\',null,\'normal\',\'paper\'],\n    [\'flash\',\'Emergency FLASH\',null,null,\'FLASH\',null,\'fast\',\'terminal\'],\n    [\'breaking\',\'Breaking News\',null,null,\'URGENT\',null,\'fast\',\'paper\'],\n    [\'economic\',\'Economic Bulletin\',null,null,\'ROUTINE\',null,\'normal\',\'paper\'],\n    [\'xinhua\',\'Xinhua News Bulletin\',\'XINHUA\',\'PEKING\',\'ROUTINE\',\'spec-xinhua\',\'normal\',\'paper\'],\n    [\'nam\',\'Non-Aligned Movement Dispatch\',\'NON-ALIGNED MOVEMENT\',null,\'ROUTINE\',\'spec-nam\',\'normal\',\'paper\']\n  ].map(([id,label,agency,origin,priority,emblem,speed,theme]) => ({id,label,agency,origin,priority,emblem,speed,theme}));\n  const agency = $(\'agency\'), priority = $(\'priority\');\n  if (!agency || !priority || $(\'iw019-presets\')) return;\n  const box = document.createElement(\'div\');\n  box.id = \'iw019-presets\';\n  box.style.cssText = \'border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0\';\n  box.innerHTML = `<p style="font-weight:bold;margin-top:0">TRANSMISSION PRESETS // IW-019</p>\n    <label for="iw019-choice">TRANSMISSION PROFILE</label>\n    <select id="iw019-choice"><option value="">SELECT A PROFILE</option></select>\n    <p id="iw019-detail" style="font-size:11px;overflow-wrap:anywhere"></p>\n    <label><input type="checkbox" id="iw019-emblem" checked style="width:auto;margin-right:8px">LOAD MATCHING EMBLEM</label>\n    <button type="button" id="iw019-apply" disabled>APPLY TRANSMISSION PROFILE</button>\n    <p id="iw019-status" role="status" aria-live="polite" style="font-size:11px;overflow-wrap:anywhere"></p>\n    <p style="font-size:11px">Apply while idle. Preserves date, headline, message and custom soundtrack. All settings remain editable. Fictional roleplay only.</p>`;\n  (document.querySelector(\'label[for="agency"]\') || agency).before(box);\n  const choice = $(\'iw019-choice\'), btn = $(\'iw019-apply\'), status = $(\'iw019-status\');\n  P.forEach(p => choice.add(new Option(p.label, p.id)));\n  const norm = s => String(s ?? \'\').trim().toLowerCase().replace(/[^a-z0-9]+/g, \' \').trim();\n  const findOption = (el, names) => Array.from(el.options || []).find(o => !o.disabled && names.some(n => norm(o.value) === norm(n) || norm(o.text) === norm(n)));\n  const notify = el => { el.dispatchEvent(new Event(\'input\',{bubbles:true})); el.dispatchEvent(new Event(\'change\',{bubbles:true})); };\n  function agencyOption(name) {\n    if (agency.tagName !== \'SELECT\') return null;\n    let option = findOption(agency,[name]);\n    if (!option) { option = new Option(name,name); agency.add(option); }\n    return option;\n  }\n  // Register named agencies up front so profile values remain selectable afterwards.\n  P.filter(p=>p.agency).forEach(p=>agencyOption(p.agency));\n  function setValue(el, value, add=false) {\n    if (!el || el.disabled || el.readOnly || value == null) return false;\n    if (el.tagName === \'SELECT\') {\n      const option = add ? agencyOption(value) : findOption(el,[value]);\n      if (!option) return false;\n      el.value = option.value;\n    } else if (el.tagName === \'INPUT\' || el.tagName === \'TEXTAREA\') el.value = value;\n    else return false;\n    notify(el); return true;\n  }\n  function selectKnown(el, names) {\n    if (!el || el.disabled || el.tagName !== \'SELECT\') return false;\n    const option = findOption(el,names);\n    if (!option) return false;\n    el.value = option.value; notify(el); return true;\n  }\n  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));\n  async function waitUntil(fn,ms=3500) {\n    const end = Date.now()+ms;\n    while (Date.now()<end) { const v=fn(); if(v) return v; await wait(60); }\n    return fn();\n  }\n  async function loadEmblem(id) {\n    // Use the existing library\'s validation, attribution and upload pipeline.\n    const region=$(\'emblem-library-region\'), search=$(\'emblem-library-search\'), select=$(\'emblem-library-choice\'), apply=$(\'emblem-library-apply\');\n    if (!region || !search || !select || !apply) return \'Emblem library unavailable; current emblem unchanged.\';\n    const ready=await waitUntil(()=>Array.from(region.options).length>1);\n    if (!ready) return \'Emblem catalog not ready; current emblem unchanged.\';\n    region.value=\'\'; region.dispatchEvent(new Event(\'change\',{bubbles:true}));\n    search.value=\'\'; search.dispatchEvent(new Event(\'input\',{bubbles:true}));\n    if (!Array.from(select.options).some(o=>o.value===id)) return \'Matching emblem missing; current emblem unchanged.\';\n    select.value=id; select.dispatchEvent(new Event(\'change\',{bubbles:true}));\n    if (apply.disabled) return \'Matching emblem unavailable or under review; current emblem unchanged.\';\n    apply.click();\n    const libStatus=$(\'emblem-library-status\');\n    const done=await waitUntil(()=>libStatus && libStatus.textContent && !/LOADING LOCAL EMBLEM/i.test(libStatus.textContent) ? libStatus.textContent : null,8000);\n    if (!done) return \'Emblem request still pending; check library status.\';\n    if (!/Sent to emblem renderer/i.test(done)) return \'Emblem library: \'+done;\n    const enabled=$(\'emblem-enabled\');\n    if (enabled && enabled.type===\'checkbox\' && !enabled.disabled && !enabled.checked) { enabled.checked=true; notify(enabled); }\n    return \'Matching emblem sent to renderer; check preview and artwork credits.\';\n  }\n  let busy=false;\n  const current=()=>P.find(p=>p.id===choice.value);\n  function update() {\n    const p=current(); btn.disabled=busy||!p;\n    $(\'iw019-detail\').textContent=p ? `${p.agency || \'Keep current agency\'} | ${p.origin || \'Keep current dateline\'} | ${p.priority}${p.emblem?\' | Matching library emblem available if installed\':\' | Keep current emblem\'}` : \'\';\n    $(\'iw019-emblem\').disabled=busy||!p?.emblem;\n  }\n  choice.addEventListener(\'change\',update);\n  btn.addEventListener(\'click\',async()=>{\n    const p=current(); if (!p || busy) return;\n    busy=true; choice.disabled=true; update(); status.textContent=\'APPLYING PROFILE...\';\n    const notes=[];\n    try {\n      if (p.agency && !setValue(agency,p.agency,true)) notes.push(\'Agency unchanged\');\n      if (p.origin && !setValue($(\'origin\'),p.origin)) notes.push(\'Dateline unchanged\');\n      if (!setValue(priority,p.priority)) {\n        if (p.priority===\'PRIORITY\' && setValue(priority,\'URGENT\')) notes.push(\'PRIORITY unavailable; used URGENT\');\n        else notes.push(\'Priority unchanged\');\n      }\n      const speeds={slow:[\'slow\',\'slow speed\',\'slow typing\'],normal:[\'normal\',\'medium\',\'standard\',\'normal speed\'],fast:[\'fast\',\'fast speed\',\'fast typing\']};\n      if (!selectKnown($(\'print-speed\'),speeds[p.speed])) notes.push(\'Typing speed retained (no matching named option)\');\n      const theme=$(\'theme\')||$(\'paper-theme\')||$(\'visual-theme\');\n      const themes={paper:[\'paper\',\'classic paper\',\'aged paper\',\'cream paper\',\'classic\'],terminal:[\'terminal\',\'green terminal\',\'green phosphor\',\'crt\']};\n      if (!selectKnown(theme,themes[p.theme])) notes.push(\'Visual theme retained\');\n      const audio=$(\'audio-enabled\');\n      if (audio?.type===\'checkbox\' && !audio.disabled) { if (!audio.checked) { audio.checked=true; notify(audio); } }\n      else notes.push(\'Audio setting retained\');\n      if (p.emblem && $(\'iw019-emblem\').checked) notes.push(await loadEmblem(p.emblem));\n      else notes.push(\'Current emblem retained\');\n      status.textContent=\'PROFILE APPLIED — \'+p.label+\'. \'+notes.join(\'. \')+\'.\';\n    } catch(error) { status.textContent=\'Profile partially applied: \'+error.message+\'. Check settings before recording.\'; }\n    finally { busy=false; choice.disabled=false; update(); }\n  });\n  update();\n})();\n'

MARKER = '<script src="js/transmission-presets.js"></script>'

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Validate compatibility without writing files')
    args = parser.parse_args()
    root = Path.cwd()
    html_path = root / 'index.html'
    module = root / 'js' / 'transmission-presets.js'
    if not html_path.is_file() or not (root/'js/emblems.js').is_file() or not (root/'js/video.js').is_file():
        raise SystemExit('Run in the updated Imperia Wire root (index.html, js/emblems.js, js/video.js required). No files changed.')
    old_bytes = html_path.read_bytes()
    html = old_bytes.decode('utf-8-sig')
    for field in ('agency','priority','origin','emblem-file'):
        if not re.search(r"\bid\s*=\s*['\"]" + field + r"['\"]", html):
            raise SystemExit(f'Missing expected control {field}. No files changed.')
    if module.exists():
        if module.read_text(encoding='utf-8') == JS and html.count(MARKER) == 1:
            print('IW-019 already installed. No changes.'); return
        raise SystemExit('Existing transmission-presets.js differs or installation incomplete. No files changed.')
    if 'transmission-presets.js' in html:
        raise SystemExit('Existing script reference found. No files changed.')
    close = list(re.finditer(r'</body\s*>', html, re.I))
    if len(close) != 1 or not re.search(r'<script\b[^>]*src=[\"\'](?:\./)?js/emblems\.js[\"\']',html,re.I):
        raise SystemExit('Unexpected HTML structure or missing emblem module reference. No files changed.')
    if args.check:
        print('Compatibility checks passed. No files changed.'); return
    # Preserve existing newline style and BOM; backup outside repo.
    sep = '\r\n' if b'\r\n' in old_bytes else '\n'
    pos = close[0].start()
    patched = html[:pos] + MARKER + sep + html[pos:]
    encoding = 'utf-8-sig' if old_bytes.startswith(b'\xef\xbb\xbf') else 'utf-8'
    backup = Path(tempfile.mkdtemp(prefix='imperia-wire-iw019-')) / 'index.html'
    shutil.copy2(html_path,backup)
    temp = None
    created = False
    try:
        with module.open('x',encoding='utf-8',newline='\n') as f:
            created=True; f.write(JS)
        with tempfile.NamedTemporaryFile(dir=root,delete=False) as f:
            temp=Path(f.name); f.write(patched.encode(encoding))
        os.replace(temp,html_path)
    except Exception:
        if created: module.unlink(missing_ok=True)
        if temp: temp.unlink(missing_ok=True)
        raise
    print('IW-019 installed: 14 transmission profiles.')
    print('Changed only index.html; added js/transmission-presets.js.')
    print('Backup:',backup)
    print('Refresh localhost (Ctrl+F5); apply a profile while idle and inspect preview before recording.')

if __name__ == '__main__':
    main()
