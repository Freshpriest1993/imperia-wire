#!/usr/bin/env python3
"""IW-023 — historical visual themes. Run from Imperia Wire repo root."""
import argparse
from pathlib import Path
import re
import tempfile
import shutil
import os

JS = '// ROTWORKS Software — IMPERIA WIRE / IW-023 historical visual themes\n// Uses the existing shared appearance controls; no changes to renderers.\n(() => {\n  \'use strict\';\n  const $ = id => document.getElementById(id);\n  if ($(\'iw023-themes\')) return;\n  const ids = [\'paper-style\',\'paper-aging\',\'ink-style\',\'paper-perforated\',\'wire-font-family\',\'wire-font-size\',\'wire-character-spacing\',\'wire-line-spacing\',\'wire-font-bold\',\'wire-paper-margin\',\'wire-document-spacing\'];\n  const controls = ids.map($);\n  const anchor = document.querySelector(\'label[for="paper-style"]\') || $(\'paper-style\');\n  if (!anchor || controls.some(c => !c) || !window.wireAppearance) {\n    console.warn(\'IW-023: Shared appearance controls not available. No settings changed.\'); return;\n  }\n  const profiles = [\n    [\'classic\',\'Classic Cold War Wire\',\'cream\',\'light\',\'black\',true,\'classic\',\'100\',\'0\',\'100\',false,\'standard\',\'standard\'],\n    [\'diplomatic\',\'Diplomatic Correspondence\',\'white\',\'none\',\'black\',false,\'formal\',\'100\',\'0\',\'125\',false,\'wide\',\'spacious\'],\n    [\'intelligence\',\'Intelligence Memorandum\',\'cream\',\'light\',\'black\',false,\'classic\',\'100\',\'0.025\',\'100\',false,\'standard\',\'standard\'],\n    [\'military\',\'Military Field Dispatch\',\'grey\',\'light\',\'black\',true,\'military\',\'100\',\'0\',\'85\',true,\'compact\',\'compact\'],\n    [\'news\',\'International News Wire\',\'white\',\'none\',\'blue\',true,\'classic\',\'100\',\'0\',\'100\',false,\'compact\',\'compact\'],\n    [\'archive\',\'Declassified Archive\',\'yellow\',\'archival\',\'faded\',false,\'classic\',\'100\',\'0.025\',\'100\',false,\'standard\',\'standard\'],\n    [\'terminal\',\'Electronic Teleprinter\',\'grey\',\'none\',\'blue\',true,\'electronic\',\'100\',\'0.05\',\'100\',false,\'standard\',\'standard\'],\n    [\'emergency\',\'Emergency Flash Dispatch\',\'cream\',\'none\',\'black\',true,\'military\',\'115\',\'0\',\'100\',true,\'compact\',\'compact\']\n  ];\n  const box = document.createElement(\'div\'); box.id=\'iw023-themes\';\n  box.style.cssText=\'border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0\';\n  box.innerHTML=`<p style="font-weight:bold;margin-top:0">HISTORICAL VISUAL THEMES // IW-023</p>\n    <label for="iw023-select">DOCUMENT THEME</label><select id="iw023-select"><option value="">Custom / choose a theme</option></select>\n    <button type="button" id="iw023-apply">APPLY VISUAL THEME</button>\n    <button type="button" id="iw023-undo" disabled>UNDO LAST THEME CHANGE</button>\n    <p id="iw023-status" role="status" aria-live="polite" style="font-size:11px;overflow-wrap:anywhere"></p>\n    <p style="font-size:11px">Period-inspired styles for paper and typography. Apply while idle. Message, letterhead, emblem, security markings and audio are unchanged. All appearance controls remain editable.</p>`;\n  anchor.before(box);\n  const select=$(\'iw023-select\'), apply=$(\'iw023-apply\'), undo=$(\'iw023-undo\'), status=$(\'iw023-status\');\n  profiles.forEach(p=>select.add(new Option(p[1],p[0])));\n  const read=()=>controls.map(c=>c.type===\'checkbox\'?c.checked:c.value);\n  const same=(a,b)=>a.every((v,i)=>v===b[i]);\n  const busy=()=>controls.some(c=>c.disabled)||$(\'record-video\')?.disabled===true;\n  let previous=null, applying=false;\n  function supported(values){\n    return controls.every((c,i)=>c.type===\'checkbox\'?typeof values[i]===\'boolean\':c.tagName===\'SELECT\'&&Array.from(c.options).some(o=>o.value===values[i]&&!o.disabled));\n  }\n  function sync(){const current=read(); select.value=profiles.find(p=>same(p.slice(2),current))?.[0]||\'\';}\n  function write(values){\n    applying=true;\n    try {\n      const changed=[];\n      controls.forEach((c,i)=>{const current=c.type===\'checkbox\'?c.checked:c.value; if(current===values[i])return; if(c.type===\'checkbox\')c.checked=values[i];else c.value=values[i];changed.push(c);});\n      changed.forEach(c=>c.dispatchEvent(new Event(\'change\',{bubbles:true})));\n    } finally {applying=false;sync();}\n  }\n  apply.addEventListener(\'click\',()=>{\n    if(busy()){status.textContent=\'Appearance locked. Apply when recording is finished.\';return;}\n    const p=profiles.find(p=>p[0]===select.value); if(!p){status.textContent=\'Select a theme first.\';return;}\n    const values=p.slice(2); if(!supported(values)){status.textContent=\'This build lacks a required appearance option. No settings changed.\';return;}\n    const current=read(); if(same(current,values)){status.textContent=\'Theme already applied.\';return;}\n    previous=current;write(values);undo.disabled=false;status.textContent=`APPLIED: ${p[1]}. Check preview and export.`;\n  });\n  undo.addEventListener(\'click\',()=>{\n    if(busy()){status.textContent=\'Appearance locked. Undo when recording is finished.\';return;}\n    if(!previous||!supported(previous)){status.textContent=\'Previous appearance unavailable.\';return;}\n    write(previous);previous=null;undo.disabled=true;status.textContent=\'Previous appearance restored.\';\n  });\n  controls.forEach(c=>c.addEventListener(\'change\',()=>{if(!applying){sync();status.textContent=\'Appearance updated manually.\';}}));\n  sync();\n})();\n'

MARKER = '<script src="js/historical-themes.js"></script>'

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Validate compatibility without writing files')
    args = parser.parse_args()
    root = Path.cwd()
    html_path = root / 'index.html'
    module = root / 'js' / 'historical-themes.js'
    if not html_path.is_file() or not (root/'js/transmission-presets.js').is_file() or not (root/'js/video.js').is_file():
        raise SystemExit('Run in the updated Imperia Wire root (index.html, js/transmission-presets.js, js/video.js required). No files changed.')
    old_bytes = html_path.read_bytes()
    html = old_bytes.decode('utf-8-sig')
    for field in ('paper-style','paper-aging','ink-style','wire-font-family'):
        if not re.search(r"\bid\s*=\s*['\"]" + field + r"['\"]", html):
            raise SystemExit(f'Missing expected appearance control {field}. No files changed.')
    if "wireAppearance" not in html:
        raise SystemExit("Shared appearance renderer not found. No files changed.")
    if module.exists():
        if module.read_text(encoding='utf-8') == JS and html.count(MARKER) == 1:
            print('IW-023 already installed. No changes.'); return
        raise SystemExit('Existing historical-themes.js differs or installation incomplete. No files changed.')
    if 'historical-themes.js' in html:
        raise SystemExit('Existing script reference found. No files changed.')
    close = list(re.finditer(r'</body\s*>', html, re.I))
    if len(close) != 1 or not re.search(r'<script\b[^>]*src=[\"\'](?:\./)?js/transmission-presets\.js[\"\']',html,re.I):
        raise SystemExit('Unexpected HTML structure or missing presets module reference. No files changed.')
    if args.check:
        print('Compatibility checks passed. No files changed.'); return
    # Preserve existing newline style and BOM; backup outside repo.
    sep = '\r\n' if b'\r\n' in old_bytes else '\n'
    pos = close[0].start()
    patched = html[:pos] + MARKER + sep + html[pos:]
    encoding = 'utf-8-sig' if old_bytes.startswith(b'\xef\xbb\xbf') else 'utf-8'
    backup = Path(tempfile.mkdtemp(prefix='imperia-wire-iw023-')) / 'index.html'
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
    print('IW-023 installed: 8 historical visual themes.')
    print('Changed only index.html; added js/historical-themes.js.')
    print('Backup:',backup)
    print('Refresh localhost (Ctrl+F5); apply a visual theme while idle and inspect preview before recording.')

if __name__ == '__main__':
    main()
