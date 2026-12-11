#!/usr/bin/env python3
"""IW-024C — composition selector and non-destructive Crisis Mode marking cleanup.
Run from the Imperia Wire repository root after IW-024B. Standard library only.
"""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

MARKER = 'IW-024C: explicit sequence composition'


def once(s, old, new):
    if s.count(old) != 1:
        raise ValueError('Expected exactly one source anchor: ' + repr(old[:120]))
    return s.replace(old, new, 1)


HELPERS = r'''  // IW-024C: explicit sequence composition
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
'''


def patch_sequence(s):
    if MARKER in s:return s
    if 'IW-023B.5: synchronized crisis timeline' not in s:raise ValueError('IW-023B.5 sequence module required.')
    s=once(s,'  function plan(dispatches, wrap, delay, hold, gap, bell) {',HELPERS+'  function plan(dispatches, wrap, delay, hold, gap, bell) {')
    s=once(s,'      const rows = wrap(d.text);','      const rows = d.rows || wrap(d.text);')
    s=once(s,'  const api={parse,plan,frame,build:()=>null};','  const api={parse,plan,frame,compose,cleanForScreen,screenText,build:()=>null};')
    s=once(s,'SEQUENTIAL DISPATCHES // IW-023B.5','SEQUENCE COMPOSITION // IW-024C')
    s=once(s,'    <label><input type="checkbox" id="iw-sequence-enabled" style="width:auto"> ENABLE MULTI-DISPATCH VIDEO</label>', '''    <label for="iw-sequence-composition">VIDEO COMPOSITION</label>
    <select id="iw-sequence-composition">
      <option value="primary" selected>PRIMARY TRANSMISSION ONLY</option>
      <option value="dispatches">SEQUENTIAL DISPATCHES ONLY</option>
      <option value="combined">COMBINED — PRIMARY THEN DISPATCHES</option>
    </select>
    <p id="iw-composition-note" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>''')
    s=once(s,"const enabled=$('iw-sequence-enabled')", "const composition=$('iw-sequence-composition')")
    s=once(s,"  function sync(){panel.hidden=mode.value!=='crisis';options.hidden=!enabled.checked;}",'''  function sync(){
    panel.hidden=mode.value!=='crisis';options.hidden=composition.value==='primary';
    const note=$('iw-composition-note');
    note.textContent=composition.value==='primary'
      ? 'RECORDING: primary transmission only. The ordinary preview shows this source; any dispatches remain saved in the editor for this session.'
      : composition.value==='combined'
      ? 'RECORDING: primary transmission FIRST, then UTC dispatches. Long primary text is split into readable screens. Use Preview Sequence for the full video composition.'
      : 'RECORDING: timestamped dispatches ONLY. The ordinary preview still shows the primary source; use Preview Sequence for the actual video composition.';
  }''')
    s=once(s,"mode.addEventListener('change',sync);enabled.addEventListener('change',sync);", "mode.addEventListener('change',sync);composition.addEventListener('change',()=>{sync();if(composition.value!=='primary')check();});")
    s=once(s,"  api.build=(wrap,delay,bell)=> enabled.checked && mode.value==='crisis' ? Object.assign(plan(parse(raw.value),wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell),{silentGaps:$('iw-sequence-silent-gaps').checked}) : null;",'''  api.build=(wrap,delay,bell)=>{
    if(mode.value!=='crisis'||composition.value==='primary')return null;
    const kind=composition.value;
    const primary=kind==='combined' ? createTransmission() : '';
    const entries=compose(kind,primary,raw.value,wrap,window.wireCrisis.settings().markings);
    return Object.assign(plan(entries,wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell),{silentGaps:$('iw-sequence-silent-gaps').checked,composition:kind});
  };''')
    s=once(s,'`${p.pages.length} dispatches valid. Estimated duration ${Math.ceil(p.end+1)} seconds (including final black screen and any initial bell).`','`${p.pages.length} screens valid (${p.composition===\'combined\'?\'primary + dispatches\':\'dispatches only\'}). Estimated duration ${Math.ceil(p.end+1)} seconds (including final black screen and any initial bell).`')
    s=once(s,'Enable Crisis Mode and multi-dispatch video first.','Select a sequential or combined composition in Crisis Mode first.') if s.count('Enable Crisis Mode and multi-dispatch video first.')==1 else s.replace('Enable Crisis Mode and multi-dispatch video first.','Select a sequential or combined composition in Crisis Mode first.')
    s=once(s,'SILENT PREVIEW — DISPATCH ', 'SILENT PREVIEW — SCREEN ')
    s=once(s,'PREVIEW SEQUENCE (SILENT)','PREVIEW SELECTED COMPOSITION (SILENT)')
    s=once(s,'EXPORT DISPATCHES (.TXT)','EXPORT SELECTED COMPOSITION (.TXT)')
    s=once(s,"      const body=entries.map(d=>d.text).join('\\n\\n---\\n\\n')+'\\n\\nIMPERIA WIRE — FICTIONAL ROLEPLAY TRANSMISSION\\n';",'''      const config=window.wireCrisis.settings();
      const texts=entries.map(d=>cleanForScreen(d.text,config.markings));
      if(composition.value==='combined')texts.unshift(cleanForScreen(createTransmission(),config.markings));
      const header=config.markings?.length ? config.markings.join(' / ')+'\\n\\n' : '';
      const body=header+texts.join('\\n\\n---\\n\\n')+'\\n\\nIMPERIA WIRE — FICTIONAL ROLEPLAY TRANSMISSION\\n';''')
    s=once(s,"'iw-sequence-enabled','iw-sequence-text'", "'iw-sequence-composition','iw-sequence-text'")
    s=once(s,"'iw-crisis-vignette','iw-crisis-drop'].forEach", "'iw-crisis-vignette','iw-crisis-drop','agency','custom-agency','date','origin','headline','message','transmission-format','classification','iw020-level','iw020-caveat','transmission-sender','transmission-recipient','transmission-reference','stamp-enabled','stamp-selection','secondary-stamp','tertiary-stamp','custom-stamp','secondary-stamp-custom','tertiary-stamp-custom'].forEach")
    s=once(s,'Dedicated sequence preview and TXT export are available; ordinary playback and PNG export are unchanged.', 'The selected composition controls video, dedicated sequence preview and sequence TXT export. Ordinary playback, regular TXT and PNG export still use the primary transmission. The video and sequence preview omit duplicate applied security wrappers when the same marks appear in the persistent header.')
    return s


def patch_video(s):
    if MARKER in s:return s
    for required in ('IW-024B: single-write capture','IW-024: advanced video export integration','IW-023B.5: synchronized crisis timeline'):
        if required not in s:raise ValueError('Missing prerequisite: '+required)
    s=once(s,'            const lines = wrapCanvasLines(ctx, createTransmission(),', '''            // IW-024C: explicit sequence composition
            const primaryText = window.wireCrisisSequence.screenText(createTransmission(),crisis);
            const lines = wrapCanvasLines(ctx, primaryText,''')
    s=once(s,'            const chars = Array.from(wrapCanvasLines(ctx,createTransmission(),width).join("\\n"));','            const primaryText = window.wireCrisisSequence.screenText(createTransmission(),c);\n            const chars = Array.from(wrapCanvasLines(ctx,primaryText,width).join("\\n"));')
    s=once(s,'status.textContent = "REC — DISPATCH " + Math.min(page.index + 1, sequence.pages.length)', 'status.textContent = "REC — SCREEN " + Math.min(page.index + 1, sequence.pages.length)')
    return s


PATCHES={'js/crisis-sequence.js':patch_sequence,'js/video.js':patch_video}


def atomic(path,data):
    fd,name=tempfile.mkstemp(prefix='.iw024c-',dir=path.parent)
    try:
        with os.fdopen(fd,'wb') as f:f.write(data)
        os.replace(name,path)
    finally:Path(name).unlink(missing_ok=True)


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');args=p.parse_args()
    try:
        if not Path('index.html').is_file():raise ValueError('Run from Imperia Wire repository root.')
        if 'IW-024B: crisis security overlay' not in Path('js/crisis-mode.js').read_text(encoding='utf-8-sig'):raise ValueError('Install IW-024B before this update.')
        originals={};updated={};states=[]
        for name,patch in PATCHES.items():
            path=Path(name);raw=path.read_bytes();s=raw.decode('utf-8-sig').replace('\r\n','\n');states.append(MARKER in s)
            new=patch(s)
            if new!=s:
                originals[path]=raw
                if b'\r\n' in raw:new=new.replace('\n','\r\n')
                updated[path]=new.encode('utf-8-sig' if raw.startswith(b'\xef\xbb\xbf') else 'utf-8')
        if any(states) and not all(states):raise ValueError('Partial IW-024C install detected; restore the matching backup first.')
        if not updated:print('IW-024C already installed. No changes.');return
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as tmp:
                for path,data in updated.items():
                    staged=Path(tmp)/path.name;staged.write_bytes(data)
                    result=subprocess.run(['node','--check',str(staged)],capture_output=True,text=True)
                    if result.returncode:raise ValueError(result.stderr)
        else:print('Node not installed; skipped local JavaScript syntax validation.')
        if args.check:print('IW-024C compatibility check passed. No files changed.');return
        backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw024c-backup-'))
        for path,data in originals.items():(backup/path.name).write_bytes(data)
        done=[]
        try:
            for path,data in updated.items():atomic(path,data);done.append(path)
        except Exception:
            for path in reversed(done):atomic(path,originals[path])
            raise
        print('IW-024C installed. Backup:',backup)
        print('Refresh localhost (Ctrl+F5). Select Crisis Mode, then VIDEO COMPOSITION.')
    except (OSError,ValueError) as e:p.exit(1,'ERROR: '+str(e)+'\nNo changes applied (unless a write failed and rollback also failed).\n')

if __name__=='__main__':main()
