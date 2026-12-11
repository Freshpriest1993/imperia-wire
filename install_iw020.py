#!/usr/bin/env python3
"""IW-020 — fictional historical security markings. Run from Imperia Wire repo root."""
import argparse
from pathlib import Path
import re
import tempfile
import shutil
import os

JS = '// ROTWORKS Software — IMPERIA WIRE / IW-020\n// Explicit, reversible message-body markings; no renderer or export monkeypatches.\n(() => {\n  \'use strict\';\n  const $ = id => document.getElementById(id);\n  const message = $(\'message\');\n  if (!message || message.tagName !== \'TEXTAREA\' || $(\'iw020-classification\')) return;\n  const levels = [\'\', \'UNCLASSIFIED\', \'CONFIDENTIAL\', \'SECRET\', \'TOP SECRET\', \'TOP SECRET / SENSITIVE\'];\n  const caveats = [\'\', \'NODIS\', \'EXDIS\', \'EYES ONLY\'];\n  const box = document.createElement(\'div\');\n  box.id = \'iw020-classification\';\n  box.style.cssText = \'border:1px solid #35513b;padding:12px;margin:12px 0;min-width:0\';\n  box.innerHTML = `<p style="font-weight:bold;margin-top:0">SECURITY MARKINGS // IW-020</p>\n    <label for="iw020-level">CLASSIFICATION</label><select id="iw020-level"></select>\n    <label for="iw020-caveat">DISTRIBUTION / HANDLING</label><select id="iw020-caveat"></select>\n    <p id="iw020-preview" style="font-size:12px;overflow-wrap:anywhere"></p>\n    <button type="button" id="iw020-apply">APPLY SECURITY MARKINGS</button>\n    <button type="button" id="iw020-clear">REMOVE SECURITY MARKINGS</button>\n    <p id="iw020-status" role="status" aria-live="polite" style="font-size:11px;overflow-wrap:anywhere"></p>\n    <p style="font-size:11px">Fictional roleplay markings only. Apply while idle. Markings are included at the beginning and end of the editable message, not separate page stamps. They do not encrypt or restrict access.</p>`;\n  (document.querySelector(\'label[for="message"]\') || message).before(box);\n  const level = $(\'iw020-level\'), caveat = $(\'iw020-caveat\'), status = $(\'iw020-status\');\n  const clear = $(\'iw020-clear\'), apply = $(\'iw020-apply\');\n  levels.forEach(v => level.add(new Option(v || \'NONE\',v)));\n  caveats.forEach(v => caveat.add(new Option(v || \'NONE\',v)));\n  const opening = text => `=== ${text} // FICTIONAL ROLEPLAY ===\\n\\n`;\n  const closing = text => `\\n\\n=== END ${text} // FICTIONAL ROLEPLAY ===`;\n  const variants = levels.flatMap(l => caveats.map(c => ({l,c,text:[l,c].filter(Boolean).join(\' // \')}))).filter(v=>v.text);\n  function unpack(value) {\n    for (const v of variants) {\n      const start = opening(v.text), end = closing(v.text);\n      if (value.length >= start.length + end.length && value.startsWith(start) && value.endsWith(end)) {\n        return {...v, body:value.slice(start.length, value.length-end.length)};\n      }\n    }\n    return {l:\'\',c:\'\',text:\'\',body:value};\n  }\n  function damaged(value) {\n    // Do not layer marks on top of a manually edited or partially deleted pair.\n    return /^=== [^\\n]*\\/\\/ FICTIONAL ROLEPLAY ===/m.test(value);\n  }\n  function preview() {\n    const text = [level.value,caveat.value].filter(Boolean).join(\' // \');\n    $(\'iw020-preview\').textContent = text ? `MARKING: ${text}` : \'MARKING: NONE\';\n  }\n  let lastValue;\n  function sync() {\n    lastValue=message.value;\n    const current = unpack(message.value);\n    level.value=current.l; caveat.value=current.c;\n    clear.disabled=!current.text;\n    preview();\n  }\n  function write(remove) {\n    if (message.disabled || message.readOnly) {status.textContent=\'Message is locked. Try again when idle.\'; return;}\n    const current = unpack(message.value);\n    if (!current.text && damaged(message.value)) {\n      status.textContent=\'Existing marking lines appear manually edited. Remove or repair those lines manually before applying.\'; return;\n    }\n    const text = remove ? \'\' : [level.value,caveat.value].filter(Boolean).join(\' // \');\n    const next = text ? opening(text)+current.body+closing(text) : current.body;\n    if (message.maxLength >= 0 && next.length > message.maxLength) {\n      status.textContent=\'Markings would exceed the message length limit. Shorten the message first. Nothing changed.\'; return;\n    }\n    if (next !== message.value) {\n      message.value=next;\n      // Existing listeners handle live preview and normal export data collection.\n      message.dispatchEvent(new Event(\'input\',{bubbles:true}));\n      message.dispatchEvent(new Event(\'change\',{bubbles:true}));\n    }\n    sync();\n    status.textContent=text ? `APPLIED: ${text}. Check preview before recording.` : \'Security markings removed; message body preserved.\';\n  }\n  level.addEventListener(\'change\',preview);\n  caveat.addEventListener(\'change\',preview);\n  apply.addEventListener(\'click\',()=>write(false));\n  clear.addEventListener(\'click\',()=>write(true));\n  message.addEventListener(\'input\',()=>{sync(); status.textContent=\'\';});\n  message.addEventListener(\'change\',()=>{if (lastValue !== message.value) sync();});\n  // Template loads may set textarea.value without firing input; resync when returning to controls.\n  box.addEventListener(\'focusin\',e=>{if (!box.contains(e.relatedTarget) && lastValue !== message.value) sync();});\n  sync();\n})();\n'

MARKER = '<script src="js/classification.js"></script>'

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Validate compatibility without writing files')
    args = parser.parse_args()
    root = Path.cwd()
    html_path = root / 'index.html'
    module = root / 'js' / 'classification.js'
    if not html_path.is_file() or not (root/'js/transmission-presets.js').is_file() or not (root/'js/video.js').is_file():
        raise SystemExit('Run in the updated Imperia Wire root (index.html, js/transmission-presets.js, js/video.js required). No files changed.')
    old_bytes = html_path.read_bytes()
    html = old_bytes.decode('utf-8-sig')
    for field in ('agency','priority','message'):
        if not re.search(r"\bid\s*=\s*['\"]" + field + r"['\"]", html):
            raise SystemExit(f'Missing expected control {field}. No files changed.')
    if module.exists():
        if module.read_text(encoding='utf-8') == JS and html.count(MARKER) == 1:
            print('IW-020 already installed. No changes.'); return
        raise SystemExit('Existing classification.js differs or installation incomplete. No files changed.')
    if 'classification.js' in html:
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
    backup = Path(tempfile.mkdtemp(prefix='imperia-wire-iw020-')) / 'index.html'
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
    print('IW-020 installed: historical security markings.')
    print('Changed only index.html; added js/classification.js.')
    print('Backup:',backup)
    print('Refresh localhost (Ctrl+F5); apply security markings while idle and inspect preview before recording.')

if __name__ == '__main__':
    main()
