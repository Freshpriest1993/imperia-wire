#!/usr/bin/env python3
"""IW-023B.3 — Crisis audio profiles. Run from Imperia Wire repository root."""
import argparse, os, re, shutil, subprocess, tempfile
from pathlib import Path

TAG = '// IW-023B.3: crisis audio profiles'
MARKER = '<script src="js/crisis-audio.js"></script>'
JS = r'''// ROTWORKS Software — IMPERIA WIRE / IW-023B.3
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const mode = $('iw-crisis-mode'), anchor = $('iw-crisis-status');
  if (!mode || !anchor || $('iw-crisis-audio-profile')) return;
  const panel = document.createElement('div');
  panel.style.cssText = 'border-top:1px solid #35513b;margin-top:12px;padding-top:8px';
  panel.innerHTML = `<p style="font-weight:bold">MILITARY TELEPRINTER AUDIO // IW-023B.3</p>
    <label for="iw-crisis-audio-profile">CRISIS AUDIO PROFILE</label>
    <select id="iw-crisis-audio-profile">
      <option value="standard">STANDARD — ORIGINAL TELEPRINTER</option>
      <option value="military" selected>MILITARY — FIELD COMMUNICATIONS</option>
      <option value="degraded">DEGRADED SIGNAL — ANALOGUE RADIO</option>
      <option value="silent">SILENT — NO CRISIS SOUND EFFECTS</option>
    </select>
    <label for="iw-crisis-radio">RADIO STATIC LEVEL</label>
    <input type="range" id="iw-crisis-radio" min="0" max="100" value="15">
    <label for="iw-crisis-hum">COMMUNICATIONS HUM LEVEL</label>
    <input type="range" id="iw-crisis-hum" min="0" max="100" value="10">
    <label><input type="checkbox" id="iw-crisis-audio-drop" checked style="width:auto"> FOLLOW VISUAL SIGNAL FADE</label>
    <p style="font-size:11px" id="iw-crisis-audio-note" role="status"></p>`;
  anchor.before(panel);
  const profile = $('iw-crisis-audio-profile'), radio = $('iw-crisis-radio'), hum = $('iw-crisis-hum'), drop = $('iw-crisis-audio-drop');
  const clamp = x => Math.max(0, Math.min(1, Number(x) || 0));
  function refresh(){
    panel.hidden = mode.value !== 'crisis';
    $('iw-crisis-audio-note').textContent = 'VIDEO EXPORT ONLY. Enable mechanical audio and set its master volume. Radio: '+radio.value+'%; hum: '+hum.value+'%. Standard bypasses effects; Silent mutes crisis effects, not an explicitly enabled soundtrack.';
  }
  profile.addEventListener('change',()=>{
    const defaults={standard:[0,0],military:[15,10],degraded:[45,20],silent:[0,0]}[profile.value];
    if(defaults){radio.value=defaults[0];hum.value=defaults[1];} refresh();
  });
  mode.addEventListener('change',refresh);radio.addEventListener('input',refresh);hum.addEventListener('input',refresh);refresh();
  function settings(crisis){
    if (!crisis?.enabled) return {profile:'standard', enabled:false};
    const p=profile.value;
    return {enabled:true,profile:['standard','military','degraded','silent'].includes(p)?p:'standard',radio:clamp(radio.value/100),hum:clamp(hum.value/100),follow:drop.checked && crisis.drop && !crisis.reduced, intensity:crisis.intensity};
  }
  // Original procedural sounds and Web Audio processing; no external sound assets.
  function makeBus(session){
    const c=session.crisisAudio;
    if(!c?.enabled || !['military','degraded'].includes(c.profile)) return;
    const ac=session.audioContext;
    const input=ac.createGain(), hp=ac.createBiquadFilter(), lp=ac.createBiquadFilter(), shaper=ac.createWaveShaper(), compressor=ac.createDynamicsCompressor(), reception=ac.createGain();
    const bad=c.profile==='degraded';
    hp.type='highpass';hp.frequency.value=bad?420:240;hp.Q.value=.7;
    lp.type='lowpass';lp.frequency.value=bad?2200:3900;lp.Q.value=.7;
    const curve=new Float32Array(2049), drive=bad?3:1.8;
    for(let i=0;i<curve.length;i++)curve[i]=Math.tanh(drive*(i/(curve.length-1)*2-1))/Math.tanh(drive);
    shaper.curve=curve;shaper.oversample='2x';
    compressor.threshold.value=-18;compressor.knee.value=12;compressor.ratio.value=3;compressor.attack.value=.005;compressor.release.value=.12;
    input.gain.value=.85; reception.gain.value=.8;
    input.connect(hp);hp.connect(lp);lp.connect(shaper);shaper.connect(compressor);compressor.connect(reception);
    reception.connect(ac.destination);reception.connect(session.audioDestination);
    session.crisisAudioBus={input,reception};
  }
  function route(session,gain){
    if(!session.crisisAudioBus)return false;
    gain.connect(session.crisisAudioBus.input);return true;
  }
  function schedule(session,start,duration,master){
    const c=session.crisisAudio,bus=session.crisisAudioBus,ac=session.audioContext;
    if(!bus || duration<=0 || !Number.isFinite(duration))return;
    master=clamp(master);
    // Match the gentle B.2 fade shape, based on the recording audio clock.
    const depth=({off:0,subtle:.24,moderate:.38,severe:.52})[c.intensity]||0;
    if(c.follow && depth && duration>8){
      const smooth=x=>{const a=clamp(x);return a*a*(3-2*a);};
      const span=Math.min(3.5,duration-8);
      if(span>.03){const curve=new Float32Array(128);for(let i=0;i<curve.length;i++){const t=8+span*i/(curve.length-1);curve[i]=.8*(1-depth*smooth((t-8)/1.2)*smooth((11.5-t)/1.2));}bus.reception.gain.setValueCurveAtTime(curve,start+8,span);}
    }
    function ambient(source,level){
      const g=ac.createGain(), end=start+duration, fade=Math.min(.18,duration/2);
      g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(level*master,start+fade);
      g.gain.setValueAtTime(level*master,end-fade);g.gain.linearRampToValueAtTime(0,end);
      source.connect(g);g.connect(bus.reception);session.sources.push(source);source.start(start);source.stop(end);
    }
    if(c.radio>0 && master>0){
      const len=ac.sampleRate*3, buffer=ac.createBuffer(1,len,ac.sampleRate), samples=buffer.getChannelData(0);
      let seed=19700314, previous=0, high=0;
      for(let i=0;i<len;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/4294967296*2-1;previous=.82*previous+.18*white;high=.93*high+.07*previous;samples[i]=(previous-high)*1.7;}
      const noise=ac.createBufferSource();noise.buffer=buffer;noise.loop=true;ambient(noise,c.radio*.18);
    }
    if(c.hum>0 && master>0){const hum=ac.createOscillator();hum.type='sine';hum.frequency.value=120;ambient(hum,c.hum*.035);}
  }
  window.wireCrisisAudio={settings,makeBus,route,schedule};
})();
'''

def patch(s):
    def sub(pattern, replacement):
        nonlocal s
        s,n=re.subn(pattern,lambda m:replacement,s,flags=re.M)
        if n!=1: raise ValueError(f'Expected one video anchor, found {n}: {pattern[:90]}')
    if 'IW-054: export integrity' not in s or 'crisis = window.wireCrisis?.settings()' not in s:
        raise ValueError('IW-054 / IW-023B.1 video engine required.')
    sub(r'session\.mechanicalAudio\s*=\s*audioEnabled\(\)\s*&&\s*delay\s*>\s*0;', TAG+'''
    session.crisisAudio = window.wireCrisisAudio?.settings(crisis) || {enabled:false,profile:'standard'};
    session.mechanicalAudio = audioEnabled() && delay > 0 && session.crisisAudio.profile !== 'silent';''')
    sub(r'session\.buffers\s*=\s*\{\};', '''session.buffers = {};
        if (session.mechanicalAudio) window.wireCrisisAudio?.makeBus(session);''')
    sub(r'gain\.connect\(context\.destination\);\s*gain\.connect\(session\.audioDestination\);', '''if (!window.wireCrisisAudio?.route(session, gain)) {
            gain.connect(context.destination);
            gain.connect(session.audioDestination);
        }''')
    sub(r'scheduleAudio\(\s*session, chars, delay, bellTime, audioStartTime \+ introTime\s*\);', '''scheduleAudio(session, chars, delay, bellTime, audioStartTime + introTime);
                window.wireCrisisAudio?.schedule(session, audioStartTime + introTime,
                    bellTime + printingTime + FINAL_HOLD_SECONDS,
                    Number(document.getElementById("audio-volume").value) / 100);''')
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
    h=Path('index.html');v=Path('js/video.js');c=Path('js/crisis-mode.js');m=Path('js/crisis-audio.js')
    if not all(x.is_file() for x in (h,v,c)):raise SystemExit('Run from Imperia Wire root with IW-023B.2 installed. No changes.')
    h0,v0=h.read_bytes(),v.read_bytes();html=h0.decode('utf-8-sig').replace('\r\n','\n');video=v0.decode('utf-8-sig').replace('\r\n','\n')
    if TAG in video or 'crisis-audio.js' in html or m.exists():
        if TAG in video and html.count(MARKER)==1 and m.is_file() and m.read_text(encoding='utf-8')==JS:print('IW-023B.3 already installed. No changes.');return
        raise SystemExit('Partial or modified installation detected. No changes.')
    try:
        if 'IW-023B.2' not in c.read_text(encoding='utf-8-sig'):raise ValueError('IW-023B.2 crisis renderer not found.')
        if not re.search(r'<script\b[^>]*src=[\"\'](?:\./)?js/crisis-mode\.js[\"\'][^>]*>\s*</script>',html):raise ValueError('Crisis module script reference missing.')
        if len(re.findall(r'</body\s*>',html,re.I))!=1:raise ValueError('Expected one closing body tag.')
        newh=re.sub(r'</body\s*>',lambda match:MARKER+'\n'+match.group(),html,flags=re.I);newv=patch(video)
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as d:
                for name,src in [('video.js',newv),('crisis-audio.js',JS)]:
                    f=Path(d)/name;f.write_text(src,encoding='utf-8');subprocess.run(['node','--check',str(f)],check=True)
        else:print('Node not available; skipped JS syntax check on this computer.')
    except (ValueError,subprocess.CalledProcessError) as e:raise SystemExit(f'Compatibility check failed: {e}\nNo files changed.')
    if args.check:print('Compatibility checks passed. No files changed.');return
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw023b3-'));shutil.copy2(h,backup/'index.html');shutil.copy2(v,backup/'video.js')
    created=False
    try:
        with m.open('x',encoding='utf-8',newline='\n') as f:created=True;f.write(JS)
        atomic(v,encode(v0,newv));atomic(h,encode(h0,newh))
    except Exception:
        atomic(h,h0);atomic(v,v0)
        if created:m.unlink(missing_ok=True)
        raise
    print('IW-023B.3 installed. Backups:',backup)
    print('Hard refresh localhost. Choose Crisis Mode and a crisis audio profile. Enable mechanical audio; record a short video.')

if __name__=='__main__':main()
