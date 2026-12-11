#!/usr/bin/env python3
"""IW-023B.4: chronological crisis dispatches. Run from Imperia Wire repo root."""
import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

TAG = '// IW-023B.4: sequential crisis dispatches'
MARKER = '<script src="js/crisis-sequence.js"></script>'
JS = r'''// ROTWORKS Software — IMPERIA WIRE / IW-023B.4
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sample = `1984-05-11 06:00
REPORTS INDICATE SOVIET FORCES HAVE ENTERED NORTHERN IRAN.
---
1984-05-11 12:00
EMERGENCY CONSULTATIONS ARE UNDERWAY BETWEEN NATO GOVERNMENTS.
---
1984-05-12 03:00
DIPLOMATIC CONTACT HAS NOT BEEN RESTORED. FURTHER INFORMATION IS UNAVAILABLE.`;
  function parse(raw) {
    if (raw.length > 12000) throw new Error('Sequence exceeds 12,000 characters.');
    const blocks = raw.trim().split(/^\s*---[ \t]*$/m);
    if (blocks.length < 2 || blocks.length > 12) throw new Error('Enter 2–12 dispatches separated by a line containing only --- .');
    let previous = -Infinity;
    return blocks.map((block, i) => {
      const rows = block.trim().split(/\r?\n/);
      const stamp = rows.shift().trim();
      const content = rows.join('\n').trim();
      const n = i + 1;
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(stamp)) throw new Error(`Dispatch ${n}: timestamp must be YYYY-MM-DD HH:MM (UTC).`);
      const value = Date.parse(stamp.replace(' ', 'T') + ':00Z');
      if (!Number.isFinite(value) || new Date(value).toISOString().slice(0,16).replace('T',' ') !== stamp) throw new Error(`Dispatch ${n}: invalid calendar date or time.`);
      if (value <= previous) throw new Error(`Dispatch ${n}: timestamps must be strictly chronological.`);
      if (!content) throw new Error(`Dispatch ${n}: message is empty.`);
      previous = value;
      return {stamp, text: stamp + ' UTC\n\n' + content.toUpperCase()};
    });
  }
  function plan(dispatches, wrap, delay, hold, gap, bell) {
    if (![delay,hold,gap,bell].every(Number.isFinite) || delay<0 || hold<3 || hold>8 || gap<0 || gap>3 || bell<0) throw new Error('Invalid sequence timing.');
    let t = bell;
    const pages = dispatches.map((d,i) => {
      const rows = wrap(d.text);
      // Match B.2's 1440 × 1080 renderer: top 106, bottom reserve 90, line step 42.
      if (rows.length > 22) throw new Error(`Dispatch ${i+1}: too long for one screen (22 wrapped lines max). Split or shorten it.`);
      const chars = Array.from(rows.join('\n'));
      const start = t, printed = start + chars.length*delay/1000, end = printed + hold;
      t = end + (i<dispatches.length-1 ? gap : 0);
      return {chars,start,printed,end};
    });
    return {pages, end:t, delay, hold, gap};
  }
  function frame(sequence, elapsed) {
    for(let i=0;i<sequence.pages.length;i++){
      const p=sequence.pages[i];
      if(elapsed<p.start) return {black:true,index:i,text:'',complete:false};
      if(elapsed<p.end){
        const count=sequence.delay===0 ? p.chars.length : Math.min(p.chars.length, Math.max(0,Math.floor((elapsed-p.start)*1000/sequence.delay+1e-8)));
        return {black:false,index:i,text:p.chars.slice(0,count).join(''),complete:count===p.chars.length};
      }
    }
    return {black:true,index:sequence.pages.length,text:'',complete:true};
  }
  const api={parse,plan,frame,build:()=>null};
  window.wireCrisisSequence=api;
  const mode=$('iw-crisis-mode'), anchor=$('iw-crisis-audio-note') || $('iw-crisis-status');
  if(!mode || !anchor || $('iw-sequence-enabled')) return;
  const panel=document.createElement('div');
  panel.id='iw-sequence-panel';panel.style.cssText='border:1px solid #35513b;padding:12px;margin:12px 0';
  panel.innerHTML=`<p style="font-weight:bold;margin-top:0">SEQUENTIAL DISPATCHES // IW-023B.4</p>
    <label><input type="checkbox" id="iw-sequence-enabled" style="width:auto"> ENABLE MULTI-DISPATCH VIDEO</label>
    <div id="iw-sequence-options" hidden>
    <label for="iw-sequence-text">CHRONOLOGICAL DISPATCHES (UTC)</label>
    <textarea id="iw-sequence-text" maxlength="12000" rows="9" placeholder="1970-01-01 08:00&#10;FIRST DISPATCH&#10;---&#10;1970-01-01 09:00&#10;SECOND DISPATCH"></textarea>
    <label for="iw-sequence-hold">READING HOLD PER DISPATCH</label>
    <select id="iw-sequence-hold"><option value="3">3 SECONDS</option><option value="5" selected>5 SECONDS</option><option value="8">8 SECONDS</option></select>
    <label for="iw-sequence-gap">BLACK SCREEN BETWEEN DISPATCHES</label>
    <select id="iw-sequence-gap"><option value="0">NONE</option><option value="1" selected>1 SECOND</option><option value="2">2 SECONDS</option><option value="3">3 SECONDS</option></select>
    <button id="iw-sequence-example" type="button">LOAD FICTIONAL IRAN CRISIS EXAMPLE</button>
    <button id="iw-sequence-check" type="button">CHECK DISPATCHES</button>
    <p id="iw-sequence-status" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>
    <p style="font-size:11px">VIDEO EXPORT ONLY. Each block begins YYYY-MM-DD HH:MM (UTC); separate blocks with a line containing --- . Write all desired headings and classifications in the blocks. Your ordinary message, live preview and TXT/PNG exports are unchanged. Existing audio profile and soundtrack settings apply; ambience may continue during black intervals.</p>
    </div>`;
  anchor.after(panel);
  const enabled=$('iw-sequence-enabled'), options=$('iw-sequence-options'), raw=$('iw-sequence-text'), status=$('iw-sequence-status');
  function sync(){panel.hidden=mode.value!=='crisis';options.hidden=!enabled.checked;}
  function check(){
    try {
      const ctx=document.createElement('canvas').getContext('2d');
      window.wireCrisis.font(ctx);
      const dispatches=parse(raw.value);
      let delay=Number($('print-speed')?.value ?? 25);if(!Number.isFinite(delay)||delay<0)delay=25;
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) delay=0;
      // Use the same existing wrapping routine used by video.js.
      const p=plan(dispatches,t=>wrapCanvasLines(ctx,t,1240),delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),0);
      status.textContent=`${p.pages.length} dispatches valid. Estimated duration ${Math.ceil(p.end+1)} seconds (up to 3 seconds extra for initial bell).`;
      if(p.end+1>240)status.textContent+=' Exceeds the 240-second export limit.';
    } catch(e){status.textContent=e.message;}
  }
  mode.addEventListener('change',sync);enabled.addEventListener('change',sync);
  $('iw-sequence-example').addEventListener('click',()=>{if(raw.value.trim()){status.textContent='Clear the editor before loading the example; your text has not been overwritten.';return;}raw.value=sample;check();});
  $('iw-sequence-check').addEventListener('click',check);
  raw.addEventListener('input',()=>{status.textContent='';});
  api.build=(wrap,delay,bell)=> enabled.checked && mode.value==='crisis' ? plan(parse(raw.value),wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell) : null;
  sync();
})();
'''

def patch(s):
    def replace(old, new):
        nonlocal s
        if s.count(old) != 1:
            raise ValueError(f'Expected exactly one video anchor: {old[:100]!r}')
        s=s.replace(old,new,1)
    if not all(x in s for x in ('IW-054: export integrity','IW-023B.1','IW-023B.3','window.wireCrisisAudio?.schedule','crisis = window.wireCrisis?.settings()')):
        raise ValueError('Requires IW-054 and Crisis Mode B.1–B.3 installed.')
    replace('            const printingTime = chars.length * delay / 1000;', '''            '''+TAG+'''
            const sequence = crisis.enabled ? window.wireCrisisSequence.build(
                text => wrapCanvasLines(ctx, text, WIDTH - 200), delay, bellTime
            ) : null;
            const printingTime = chars.length * delay / 1000;''')
    replace('''            const totalTime =
                introTime +''','''            const totalTime = sequence ? sequence.end + outroTime :
                introTime +''')
    replace('''                scheduleAudio(session, chars, delay, bellTime, audioStartTime + introTime);
                window.wireCrisisAudio?.schedule(session, audioStartTime + introTime,
                    bellTime + printingTime + FINAL_HOLD_SECONDS,
                    Number(document.getElementById("audio-volume").value) / 100);''','''                if (sequence) {
                    sequence.pages.forEach((page, index) => {
                        const initialBell = index === 0 ? bellTime : 0;
                        scheduleAudio(session, page.chars, delay, initialBell,
                            audioStartTime + page.start - initialBell);
                    });
                    // One ambient bed and one signal-fade envelope for the whole sequence.
                    window.wireCrisisAudio?.schedule(session, audioStartTime, sequence.end,
                        Number(document.getElementById("audio-volume").value) / 100);
                } else {
                    scheduleAudio(session, chars, delay, bellTime, audioStartTime + introTime);
                    window.wireCrisisAudio?.schedule(session, audioStartTime + introTime,
                        bellTime + printingTime + FINAL_HOLD_SECONDS,
                        Number(document.getElementById("audio-volume").value) / 100);
                }''')
    replace('''                const printElapsed =
                    Math.max(0, elapsed - introTime - bellTime);''','''                if (sequence) {
                    const page = window.wireCrisisSequence.frame(sequence, elapsed);
                    if (page.black) drawCinematicCard(ctx, true);
                    else drawFrame(ctx, page.text, page.complete);
                    captureFrame();
                    if (preview.textContent !== page.text) preview.textContent = page.text;
                    const seconds = Math.floor(elapsed);
                    if (seconds !== previousSecond) {
                        status.textContent = "REC — DISPATCH " + Math.min(page.index + 1, sequence.pages.length) +
                            " / " + sequence.pages.length + " — " + seconds + " / " + Math.ceil(totalTime) + " SEC";
                        previousSecond = seconds;
                    }
                    if (elapsed >= totalTime) {
                        session.completed = true;
                        finishRecording();
                        return;
                    }
                    session.frame = requestAnimationFrame(animate);
                    return;
                }

                const printElapsed =
                    Math.max(0, elapsed - introTime - bellTime);''')
    return s

def atomic(path,data):
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
            tmp=Path(f.name);f.write(data)
        os.replace(tmp,path)
    finally:
        if tmp:tmp.unlink(missing_ok=True)

def encode(old,text):
    if b'\r\n' in old:text=text.replace('\n','\r\n')
    return text.encode('utf-8-sig' if old.startswith(b'\xef\xbb\xbf') else 'utf-8')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');args=p.parse_args()
    h=Path('index.html');v=Path('js/video.js');c=Path('js/crisis-mode.js');a=Path('js/crisis-audio.js');m=Path('js/crisis-sequence.js')
    if not all(x.is_file() for x in (h,v,c,a)):raise SystemExit('Run from Imperia Wire root with IW-023B.3 installed. No changes.')
    h0,v0=h.read_bytes(),v.read_bytes();html=h0.decode('utf-8-sig').replace('\r\n','\n');video=v0.decode('utf-8-sig').replace('\r\n','\n')
    if TAG in video or 'crisis-sequence.js' in html or m.exists():
        if TAG in video and html.count(MARKER)==1 and m.is_file() and m.read_text(encoding='utf-8')==JS:print('IW-023B.4 already installed. No changes.');return
        raise SystemExit('Partial or modified installation detected. No changes.')
    try:
        if 'IW-023B.2' not in c.read_text(encoding='utf-8-sig') or 'IW-023B.3' not in a.read_text(encoding='utf-8-sig'):raise ValueError('Expected B.2 renderer and B.3 audio module.')
        for name in ('crisis-mode','crisis-audio'):
            if not re.search(r'<script\b[^>]*src=["\'](?:\./)?js/'+name+r'\.js["\'][^>]*>\s*</script>',html):raise ValueError(f'{name} module script reference missing.')
        if len(re.findall(r'</body\s*>',html,re.I))!=1:raise ValueError('Expected one closing body tag.')
        newh=re.sub(r'</body\s*>',lambda match:MARKER+'\n'+match.group(),html,flags=re.I);newv=patch(video)
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as d:
                for name,src in [('video.js',newv),('crisis-sequence.js',JS)]:
                    f=Path(d)/name;f.write_text(src,encoding='utf-8');subprocess.run(['node','--check',str(f)],check=True)
        else:print('Node not available; skipped JS syntax check on this computer.')
    except (ValueError,subprocess.CalledProcessError) as e:raise SystemExit(f'Compatibility check failed: {e}\nNo files changed.')
    if args.check:print('Compatibility checks passed. No files changed.');return
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw023b4-'));shutil.copy2(h,backup/'index.html');shutil.copy2(v,backup/'video.js')
    created=False
    try:
        with m.open('x',encoding='utf-8',newline='\n') as f:created=True;f.write(JS)
        atomic(v,encode(v0,newv));atomic(h,encode(h0,newh))
    except Exception:
        atomic(h,h0);atomic(v,v0)
        if created:m.unlink(missing_ok=True)
        raise
    print('IW-023B.4 installed. Backups:',backup)
    print('Hard refresh localhost. Select Crisis Mode, enable multi-dispatch video, load example, then record.')

if __name__=='__main__':main()
