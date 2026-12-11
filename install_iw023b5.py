#!/usr/bin/env python3
"""IW-023B.5 — Crisis Mode integration and refinement. Run at Imperia Wire root."""
import argparse, os, shutil, subprocess, tempfile
from pathlib import Path

TAG = 'IW-023B.5: synchronized crisis timeline'

def replace(s, old, new):
    if s.count(old) != 1:
        raise ValueError('Expected exactly one anchor: '+repr(old[:120]))
    return s.replace(old,new,1)

def patch_video(s):
    if 'IW-023B.4: sequential crisis dispatches' not in s or 'IW-054: export integrity' not in s:
        raise ValueError('B.4 and IW-054 required')
    s=replace(s,'                if (sequence) {\n                    const page = window.wireCrisisSequence.frame(sequence, elapsed);',
              '                // '+TAG+'\n                if (crisis.enabled) crisis.elapsed = elapsed;\n                if (sequence) {\n                    const page = window.wireCrisisSequence.frame(sequence, elapsed);')
    s=replace(s,'window.wireCrisisAudio?.schedule(session, audioStartTime, sequence.end,\n                        Number(document.getElementById("audio-volume").value) / 100);',
              'window.wireCrisisAudio?.schedule(session, audioStartTime, sequence.end,\n                        Number(document.getElementById("audio-volume").value) / 100, sequence);')
    s=replace(s,'            if (introTime > 0) {\n                drawCinematicCard(ctx, false);',
              '            if (sequence || introTime > 0) {\n                drawCinematicCard(ctx, false);')
    return s

def patch_renderer(s):
    return replace(s,'    const f=signal(c,(now-clocks.get(c))/1000);',
        '    // '+TAG+'\n    const f=signal(c,Number.isFinite(c.elapsed)?Math.max(0,c.elapsed):(now-clocks.get(c))/1000);')

def patch_audio(s):
    s=replace(s,'  function schedule(session,start,duration,master){','  // '+TAG+'\n  function schedule(session,start,duration,master,sequence){')
    s=replace(s,'    function ambient(source,level){', '''    // Gate only the procedural ambience; an explicitly selected soundtrack remains independent.
    let destination=bus.reception;
    if(sequence?.silentGaps && sequence.gap>0){
      const gate=ac.createGain();gate.gain.setValueAtTime(1,start);gate.connect(bus.reception);destination=gate;
      for(let i=0;i<sequence.pages.length-1;i++){
        const end=sequence.pages[i].end, next=sequence.pages[i+1].start;
        if(next<=end)continue;
        gate.gain.setValueAtTime(1,start+end-.10);
        gate.gain.linearRampToValueAtTime(0,start+end);
        gate.gain.setValueAtTime(0,start+next);
        gate.gain.linearRampToValueAtTime(1,start+next+.10);
      }
    }
    function ambient(source,level){''')
    return replace(s,'source.connect(g);g.connect(bus.reception);session.sources.push(source);','source.connect(g);g.connect(destination);session.sources.push(source);')

UI = r'''
  // IW-023B.5: synchronized crisis timeline
  let previewFrame=null, previewStarted=0;
  const previewBox=$('iw-sequence-preview-box'), previewCanvas=$('iw-sequence-preview-canvas');
  const previewStatus=$('iw-sequence-preview-status');
  function stopSequencePreview(hide=true){
    if(previewFrame!==null)cancelAnimationFrame(previewFrame);
    previewFrame=null;
    if(hide)previewBox.hidden=true;
  }
  function makePlan(){
    const ctx=document.createElement('canvas').getContext('2d');
    window.wireCrisis.font(ctx);
    let delay=Number($('print-speed')?.value ?? 25);
    if(!Number.isFinite(delay)||delay<0)delay=25;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)delay=0;
    const priority=$('priority')?.value;
    const profile=$('iw-crisis-audio-profile')?.value;
    // Match video.js when the existing audioEnabled helper is available.
    const mechanical=typeof audioEnabled==='function' && audioEnabled() && delay>0 && profile!=='silent';
    const bell=mechanical && ['FLASH','URGENT','PRIORITY'].includes(priority)?3:0;
    return api.build(t=>wrapCanvasLines(ctx,t,1240),delay,bell);
  }
  $('iw-sequence-preview').addEventListener('click',()=>{
    stopSequencePreview();
    try{
      const p=makePlan();if(!p)throw new Error('Enable Crisis Mode and multi-dispatch video first.');
      const total=p.end+1;if(total>240)throw new Error('Sequence exceeds 240 seconds. Shorten it or choose a faster speed.');
      const ctx=previewCanvas.getContext('2d');
      const config=window.wireCrisis.settings();
      previewBox.hidden=false;previewStarted=performance.now();
      function tick(now){
        previewFrame=null;
        const elapsed=Math.max(0,(now-previewStarted)/1000);config.elapsed=elapsed;
        const f=api.frame(p,elapsed);
        if(f.black){ctx.fillStyle='#000';ctx.fillRect(0,0,1440,1080);}
        else window.wireCrisis.draw(ctx,f.text,1440,1080,config);
        previewStatus.textContent=elapsed>=total?'PREVIEW COMPLETE (SILENT)':`SILENT PREVIEW — DISPATCH ${Math.min(f.index+1,p.pages.length)} / ${p.pages.length} — ${Math.floor(elapsed)} / ${Math.ceil(total)} SEC`;
        if(elapsed<total)previewFrame=requestAnimationFrame(tick);
      }
      tick(previewStarted);
    }catch(e){status.textContent=e.message;}
  });
  $('iw-sequence-stop').addEventListener('click',()=>stopSequencePreview());
  $('iw-sequence-export-text').addEventListener('click',()=>{
    try{
      const entries=parse(raw.value);
      const body=entries.map(d=>d.text).join('\n\n---\n\n')+'\n\nIMPERIA WIRE — FICTIONAL ROLEPLAY TRANSMISSION\n';
      const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='imperia-wire-crisis-sequence.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){status.textContent=e.message;}
  });
  ['iw-crisis-mode','iw-sequence-enabled','iw-sequence-text','iw-sequence-hold','iw-sequence-gap','print-speed','priority','iw-crisis-intensity','iw-crisis-audio-profile','audio-enabled','iw-crisis-scan','iw-crisis-noise','iw-crisis-tracking','iw-crisis-glow','iw-crisis-vignette','iw-crisis-drop'].forEach(id=>{
    const el=$(id);el?.addEventListener('change',()=>stopSequencePreview());el?.addEventListener('input',()=>stopSequencePreview());
  });
  $('record-video')?.addEventListener('click',()=>stopSequencePreview(),true);
  $('transmit')?.addEventListener('click',()=>stopSequencePreview(),true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSequencePreview();});
'''

def patch_sequence(s):
    s=replace(s,'    <button id="iw-sequence-check" type="button">CHECK DISPATCHES</button>', '''    <button id="iw-sequence-check" type="button">CHECK DISPATCHES</button>
    <label><input type="checkbox" id="iw-sequence-silent-gaps" checked style="width:auto"> MUTE RADIO STATIC AND HUM BETWEEN DISPATCHES</label>
    <button id="iw-sequence-preview" type="button">PREVIEW SEQUENCE (SILENT)</button>
    <button id="iw-sequence-export-text" type="button">EXPORT DISPATCHES (.TXT)</button>
    <div id="iw-sequence-preview-box" hidden>
      <canvas id="iw-sequence-preview-canvas" width="1440" height="1080" style="width:100%;height:auto;background:#000;display:block" aria-label="Silent sequence preview"></canvas>
      <p id="iw-sequence-preview-status" role="status"></p>
      <button id="iw-sequence-stop" type="button">CLOSE PREVIEW</button>
    </div>''')
    s=replace(s,'SEQUENTIAL DISPATCHES // IW-023B.4','SEQUENTIAL DISPATCHES // IW-023B.5')
    s=replace(s,'VIDEO EXPORT ONLY. Each block begins YYYY-MM-DD HH:MM (UTC); separate blocks with a line containing --- . Write all desired headings and classifications in the blocks. Your ordinary message, live preview and TXT/PNG exports are unchanged. Existing audio profile and soundtrack settings apply; ambience may continue during black intervals.',
              'Each block begins YYYY-MM-DD HH:MM (UTC); separate blocks with --- . Write desired headings and classifications in the blocks. Dedicated sequence preview and TXT export are available; ordinary playback and PNG export are unchanged. Soundtracks are independent of gap muting.')
    s=replace(s,"  api.build=(wrap,delay,bell)=> enabled.checked && mode.value==='crisis' ? plan(parse(raw.value),wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell) : null;",
        "  api.build=(wrap,delay,bell)=> enabled.checked && mode.value==='crisis' ? Object.assign(plan(parse(raw.value),wrap,delay,Number($('iw-sequence-hold').value),Number($('iw-sequence-gap').value),bell),{silentGaps:$('iw-sequence-silent-gaps').checked}) : null;"+UI)
    # Use the same timing estimate as preview/recording, including initial bell.
    start=s.index('      const ctx=document.createElement(\'canvas\').getContext(\'2d\');',s.index('  function check(){'))
    end=s.index('\n    } catch(e)',start)
    s=s[:start]+'''      const p=makePlan();if(!p)throw new Error('Enable Crisis Mode and multi-dispatch video first.');
      status.textContent=`${p.pages.length} dispatches valid. Estimated duration ${Math.ceil(p.end+1)} seconds (including final black screen and any initial bell).`;
      if(p.end+1>240)status.textContent+=' Exceeds the 240-second export limit.';'''+s[end:]
    return s

PATCHES={'js/video.js':patch_video,'js/crisis-mode.js':patch_renderer,'js/crisis-audio.js':patch_audio,'js/crisis-sequence.js':patch_sequence}
def atomic(path,data):
    tmp=None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:tmp=Path(f.name);f.write(data)
        os.replace(tmp,path)
    finally:
        if tmp:tmp.unlink(missing_ok=True)

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--check',action='store_true');args=ap.parse_args()
    paths=[Path(x) for x in PATCHES]
    if not Path('index.html').is_file() or not all(p.is_file() for p in paths):raise SystemExit('Run from Imperia Wire repository root with B.4 installed. No changes.')
    original={p:p.read_bytes() for p in paths};sources={p:b.decode('utf-8-sig').replace('\r\n','\n') for p,b in original.items()}
    installed=[TAG in s for s in sources.values()]
    if all(installed):print('IW-023B.5 already installed. No changes.');return
    if any(installed):raise SystemExit('Partial B.5 install detected. Restore backups before retrying. No changes.')
    try:
        changed={p:PATCHES[p.as_posix()](s) for p,s in sources.items()}
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as d:
                for p,s in changed.items():
                    f=Path(d)/p.name;f.write_text(s,encoding='utf-8');subprocess.run(['node','--check',str(f)],check=True)
        else:print('Node not available: local JS syntax check skipped.')
    except (ValueError,subprocess.CalledProcessError) as e:raise SystemExit(f'Compatibility check failed: {e}\nNo files changed.')
    if args.check:print('Compatibility checks passed. No files changed.');return
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw023b5-'));(backup/'js').mkdir()
    for p in paths:shutil.copy2(p,backup/p)
    try:
        for p,s in changed.items():
            b=original[p];s=s.replace('\n','\r\n') if b'\r\n' in b else s
            atomic(p,s.encode('utf-8-sig' if b.startswith(b'\xef\xbb\xbf') else 'utf-8'))
    except Exception:
        for p,b in original.items():atomic(p,b)
        raise
    print('IW-023B.5 installed. Backups:',backup)
    print('Hard refresh localhost. Enable Crisis Mode + Multi-Dispatch Video, then Preview Sequence or Export Dispatches.')
if __name__=='__main__':main()
