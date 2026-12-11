#!/usr/bin/env python3
"""IW-024B — Crisis markings and video frame pacing. Run from Imperia Wire root."""
import argparse, os, shutil, tempfile, subprocess
from pathlib import Path

MARKER = 'IW-024B: single-write capture'
MARKINGS = 'IW-024B: crisis security overlay'

def once(s, old, new):
    if s.count(old) != 1:
        raise ValueError('Expected one matching source anchor: ' + repr(old[:110]))
    return s.replace(old,new,1)

def patch_video(s):
    if MARKER in s: return s
    if 'IW-024: advanced video export integration' not in s or 'IW-023B.5: synchronized crisis timeline' not in s:
        raise ValueError('IW-024 and IW-023B.5 are required.')
    old='''            let videoStream = exportSurface.canvas.captureStream(0);
            let videoTrack = videoStream.getVideoTracks()[0];
            if (typeof videoTrack.requestFrame !== "function") {
                videoTrack.stop();
                videoStream = exportSurface.canvas.captureStream(exportConfig.fps);
                videoTrack = videoStream.getVideoTracks()[0];
            }
            const captureFrame = () => {exportSurface.copy(); videoTrack.requestFrame?.();};'''
    new='''            // IW-024B: single-write capture. Use one capture path, never mix auto capture and manual requests.
            const videoStream = exportSurface.canvas.captureStream(exportConfig.fps);
            const videoTrack = videoStream.getVideoTracks()[0];
            const captureFrame = () => exportSurface.copy();'''
    s=once(s,old,new)
    s=once(s,'            let lastCapture = -Infinity;', '            const frameClock = window.wireVideoExport.frameClock(exportConfig.fps);')
    s=once(s,'''                if (now - lastCapture < 1000 / exportConfig.fps - 1) {
                    session.frame = requestAnimationFrame(animate);
                    return;
                }
                lastCapture = now;''','''                if (!frameClock.ready(now)) {
                    session.frame = requestAnimationFrame(animate);
                    return;
                }''')
    # Preserve existing encoder integrity and timing logic, including final hold.
    return s

CLOCK = '''    // IW-024B: single-write capture
    // One update per elapsed-time slot; missed slots are dropped, not replayed.
    function frameClock(fps) {
        const period=1000/fps;
        let first=null, lastSlot=0;
        return {ready(now) {
            if (!Number.isFinite(now)) return false;
            if (first===null) {first=now; return true;}
            const slot=Math.floor((now-first)/period+1e-9);
            if(slot<=lastSlot)return false;
            lastSlot=slot;return true;
        }};
    }
'''

def patch_export(s):
    if MARKER in s: return s
    s=once(s,'        if(source.width===config.width && source.height===config.height) return {canvas:source,copy:()=>{}};\n','')
    # Dedicated recording surface even at native size; letterbox once, then one draw per frame.
    s=once(s,"        return {canvas,copy(){ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,r.x,r.y,r.width,r.height);}};", "        ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);\n        return {canvas,copy(){ctx.drawImage(source,r.x,r.y,r.width,r.height);}};")
    s=once(s,'    window.wireVideoExport={dimensions,rate,fit,settings,surface,report};',CLOCK+'    window.wireVideoExport={dimensions,rate,fit,settings,surface,report,frameClock};')
    return once(s,'ADVANCED VIDEO EXPORT // IW-024</p>','ADVANCED VIDEO EXPORT // IW-024B</p>')

SECURITY = r'''  // IW-024B: crisis security overlay. No changes to paper stamps or message text.
  const priorityMarks = new Set(['FLASH','URGENT','IMMEDIATE','PRIORITY','ROUTINE']);
  function securityMarks(){
    const result=[];
    const add=value=>{
      for(const part of String(value||'').toUpperCase().split(/\s*\/\/\s*/)){
        const mark=part.replace(/\s+/g,' ').trim();
        if(mark && !['NONE','AUTOMATIC','FICTIONAL ROLEPLAY'].includes(mark) && !priorityMarks.has(mark) && !result.includes(mark))result.push(mark);
      }
    };
    // IW-020 applied text and current selections (visible in Crisis Mode without rewriting message).
    const body=$('message')?.value||'';
    const applied=body.match(/^=== ([^\n]+?) \/\/ FICTIONAL ROLEPLAY ===\r?\n/);
    if(applied)add(applied[1]);
    add($('iw020-level')?.value);add($('iw020-caveat')?.value);
    // Older classified transmission template and paper document stamp system.
    if($('transmission-format')?.value==='classified')add($('classification')?.value);
    for(const mark of window.wireStamp?.getAll?.() || [])add(mark);
    return result;
  }
  const securityHeader=document.createElement('div');
  securityHeader.className='iw-crisis-security-header';
  securityHeader.style.cssText='position:absolute;top:2%;left:6%;right:6%;text-align:center;color:#e9e7df;font:bold clamp(8px,1.1vw,13px) Courier New,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:3;pointer-events:none;';
  securityHeader.setAttribute('aria-label','Crisis security markings');
  paper.append(securityHeader);
  function syncSecurity(){
    const marks=securityMarks();
    securityHeader.textContent=marks.join(' / ');
    securityHeader.hidden=mode.value!=='crisis'||!marks.length;
  }
  // Legacy controls may update their stamp state in their own event listeners first.
  document.addEventListener('change',syncSecurity);
  document.addEventListener('input',syncSecurity);
  document.addEventListener('click',()=>queueMicrotask(syncSecurity));
  const securityStyle=document.createElement('style');
  securityStyle.textContent='.paper.iw-crisis-screen > .iw-crisis-security-header:not([hidden]){display:block!important}.paper:not(.iw-crisis-screen) > .iw-crisis-security-header,.iw-crisis-security-header[hidden]{display:none!important}';
  document.head.append(securityStyle);
'''
DRAW = '''    // Keep markings visible even as rolling body text scrolls off screen.
    const markingText=(c.markings||[]).join(' / ');
    if(markingText){
      ctx.save();ctx.fillStyle='#e9e7df';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 26px "Courier New", monospace';
      ctx.fillText(markingText,width/2,48,width-200);ctx.restore();
    }
'''
def patch_crisis(s):
    if MARKINGS in s: return s
    if 'IW-023B.5: synchronized crisis timeline' not in s:raise ValueError('Crisis renderer B.5 required.')
    s=once(s,':not(#output):not(.disclaimer):not(.iw-crisis-fx)',':not(#output):not(.disclaimer):not(.iw-crisis-fx):not(.iw-crisis-security-header)')
    s=once(s,'  function settings() {',SECURITY+'  function settings() {')
    s=once(s,'return {enabled:mode.value===\'crisis\',scanlines:scan.checked,music:music.checked,', "return {enabled:mode.value==='crisis',scanlines:scan.checked,music:music.checked,markings:securityMarks(),")
    s=once(s,'    const c=settings();const on=c.enabled;','    const c=settings();const on=c.enabled;syncSecurity();')
    s=once(s,'    // Keep the fictional roleplay identifier legible regardless of signal quality.',DRAW+'    // Keep the fictional roleplay identifier legible regardless of signal quality.')
    return once(s,'TRANSMISSION FORMAT // IW-023B.2</p>','TRANSMISSION FORMAT // IW-024B</p>')

PATCHES={'js/video.js':patch_video,'js/video-export-settings.js':patch_export,'js/crisis-mode.js':patch_crisis}

def atomic(path,data):
    fd,name=tempfile.mkstemp(prefix='.iw024b-',dir=path.parent)
    try:
        with os.fdopen(fd,'wb') as f:f.write(data)
        os.replace(name,path)
    finally:Path(name).unlink(missing_ok=True)

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');args=p.parse_args()
    try:
        if not Path('index.html').is_file():raise ValueError('Run from Imperia Wire repository root.')
        originals={};updated={}
        for name,patch in PATCHES.items():
            path=Path(name);raw=path.read_bytes();s=raw.decode('utf-8-sig').replace('\r\n','\n');new=patch(s)
            if new!=s:
                originals[path]=raw
                if b'\r\n' in raw:new=new.replace('\n','\r\n')
                updated[path]=new.encode('utf-8-sig' if raw.startswith(b'\xef\xbb\xbf') else 'utf-8')
        if not updated:print('IW-024B already installed. No changes.');return
        # Syntax-check staged JS when Node is installed; no dependency required.
        with tempfile.TemporaryDirectory() as tmp:
            for path,data in updated.items():
                staged=Path(tmp)/path.name;staged.write_bytes(data)
                if shutil.which('node'):
                    result=subprocess.run(['node','--check',str(staged)],capture_output=True,text=True)
                    if result.returncode:raise ValueError(result.stderr)
        if args.check:print('IW-024B compatibility check passed. No files changed.');return
        backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw024b-backup-'))
        for path,data in originals.items(): (backup/path.name).write_bytes(data)
        done=[]
        try:
            for path,data in updated.items():atomic(path,data);done.append(path)
        except Exception:
            for path in reversed(done):atomic(path,originals[path])
            raise
        print('IW-024B installed. Backup:',backup)
        print('Refresh localhost (Ctrl+F5). Verify markings and repeat 720p / 30 FPS export.')
    except (OSError,ValueError) as e:p.exit(1,'ERROR: '+str(e)+'\n')
if __name__=='__main__':main()
