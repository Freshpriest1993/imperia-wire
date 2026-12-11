#!/usr/bin/env python3
"""IW-026A: force fresh emblem scripts and expose initialization failures."""
from pathlib import Path
import re, shutil, tempfile, sys

def install(root):
    root=Path(root).resolve()
    index=root/'index.html'; lib=root/'js/emblems.js'; module=root/'js/community-emblems.js'
    if not all(p.is_file() for p in (index,lib,module)):
        raise ValueError('Run from the IW-026 repository root after installing IW-026.')
    html, library, js=(p.read_text(encoding='utf-8-sig') for p in (index,lib,module))
    if 'window.wireEmblemLibrary = {setCommunityEntries' not in library:
        raise ValueError('emblems.js is missing the IW-026 community integration. Restore the original IW-026 installation before applying this fix.')
    for name in ('emblems','community-emblems'):
        pattern=r'<script src="js/'+name+r'\.js(?:\?[^"\s]*)?"></script>'
        html,count=re.subn(pattern,f'<script src="js/{name}.js?v=iw026a"></script>',html)
        if count!=1: raise ValueError(f'Expected exactly one {name}.js script tag.')
    if html.index('js/emblems.js?v=iw026a')>html.index('js/community-emblems.js?v=iw026a'):
        raise ValueError('Unexpected script loading order.')
    old="  if(!api||$('iw026-panel'))return;"
    new="""  // IW-026A: show startup failures rather than silently returning.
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
  console.info('IMPERIA WIRE: IW-026A community emblem module initializing.');"""
    if old in js: js=js.replace(old,new,1)
    elif '// IW-026A: show startup failures' not in js: raise ValueError('Unexpected community module layout.')
    old_panel="panel.className='wire-section';panel.innerHTML="
    new_panel="panel.className='wire-section';panel.open=true;panel.innerHTML="
    if old_panel in js: js=js.replace(old_panel,new_panel,1)
    elif new_panel not in js: raise ValueError('Unexpected community panel layout.')
    changes={p:s for p,s in ((index,html),(module,js)) if p.read_text(encoding='utf-8-sig')!=s}
    if not changes: print('IW-026A already installed.'); return
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw026a-backup-'))
    for p in changes:
        dest=backup/p.relative_to(root); dest.parent.mkdir(parents=True,exist_ok=True); shutil.copy2(p,dest)
    try:
        for p,s in changes.items(): p.write_text(s,encoding='utf-8',newline='\n')
    except Exception:
        for p in changes: shutil.copy2(backup/p.relative_to(root),p)
        raise
    print('IW-026A installed. Backup:',backup)
    print('Refresh localhost. The community panel should be expanded; check Console if a startup warning appears.')

if __name__=='__main__':
    try: install(Path.cwd())
    except Exception as e: print('INSTALL FAILED:',e,file=sys.stderr);sys.exit(1)
