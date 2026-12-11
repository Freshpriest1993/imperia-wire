#!/usr/bin/env python3
"""IW-023B.1 — Cold War Crisis Mode. Offline, guarded installer."""
import argparse
from pathlib import Path
import os
import re
import shutil
import tempfile
import subprocess

MARKER = '<script src="js/crisis-mode.js"></script>'
TAG = '// IW-023B.1: crisis rendering integration'
JS = r'''// ROTWORKS Software — IMPERIA WIRE / IW-023B.1
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const paper = document.querySelector('.paper'), output = $('output');
  const anchor = document.querySelector('label[for="agency"]') || $('agency');
  if (!paper || !output || !anchor || $('iw-crisis-mode')) return;
  const panel = document.createElement('div');
  panel.style.cssText = 'border:1px solid #35513b;padding:12px;margin:12px 0';
  panel.innerHTML = `<p style="font-weight:bold;margin-top:0">TRANSMISSION FORMAT // IW-023B.1</p>
    <label for="iw-crisis-mode">BROADCAST FORMAT</label>
    <select id="iw-crisis-mode"><option value="paper">TRADITIONAL PAPER TELEPRINTER</option><option value="crisis">COLD WAR CRISIS MODE (4:3)</option></select>
    <label><input id="iw-crisis-scan" type="checkbox" checked style="width:auto"> SUBTLE ANALOGUE SCANLINES</label>
    <label><input id="iw-crisis-music" type="checkbox" style="width:auto"> INCLUDE SELECTED SOUNDTRACK</label>
    <p style="font-size:11px" id="iw-crisis-status" role="status"></p>`;
  anchor.before(panel);
  const style = document.createElement('style');
  style.textContent = `
    .paper.iw-crisis-screen {position:relative!important;box-sizing:border-box!important;background:#000!important;background-image:none!important;color:#e9e7df!important;border:1px solid #3b403c!important;box-shadow:none!important;min-height:0!important;aspect-ratio:4/3;overflow:hidden;padding:5.8%!important;display:flex!important;flex-direction:column;justify-content:flex-start;}
    .paper.iw-crisis-screen::before,.paper.iw-crisis-screen::after {display:none!important;}
    .paper.iw-crisis-screen > :not(#output):not(.disclaimer) {display:none!important;}
    .paper.iw-crisis-screen #output {color:#e9e7df!important;font-family:'Courier New',monospace!important;font-size:clamp(10px,1.35vw,18px)!important;line-height:1.32!important;letter-spacing:0!important;font-weight:normal!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important;overflow:hidden!important;min-height:0;flex:1;margin:0!important;padding:0!important;}
    .paper.iw-crisis-screen .disclaimer {color:#b0b0aa!important;background:transparent!important;border:0!important;font:10px 'Courier New',monospace!important;padding:8px 0 0!important;margin:0!important;text-align:center;}
    .paper.iw-crisis-screen.iw-crisis-scan::after {display:block!important;content:'';position:absolute!important;inset:0!important;width:auto!important;height:auto!important;pointer-events:none;background:repeating-linear-gradient(to bottom,transparent 0px,transparent 3px,rgba(0,0,0,.12) 4px)!important;}
  `;
  document.head.append(style);
  const mode = $('iw-crisis-mode'), scan = $('iw-crisis-scan'), music = $('iw-crisis-music');
  function settings() {return {enabled:mode.value==='crisis',scanlines:scan.checked,music:music.checked};}
  function sync(){
    const c=settings();paper.classList.toggle('iw-crisis-screen',c.enabled);paper.classList.toggle('iw-crisis-scan',c.enabled&&c.scanlines);
    $('iw-crisis-status').textContent=c.enabled?'4:3 monochrome video; no emblem or paper decorations; 5-second final hold and cut to black. PNG stays in paper format.':'Traditional paper and existing export settings retained.';
    if(c.enabled)output.scrollTop=output.scrollHeight;
  }
  mode.addEventListener('change',sync);scan.addEventListener('change',sync);
  new MutationObserver(()=>{if(settings().enabled)output.scrollTop=output.scrollHeight;}).observe(output,{childList:true,characterData:true,subtree:true});
  function font(ctx){ctx.font='32px "Courier New", monospace';ctx.textAlign='left';ctx.textBaseline='alphabetic';if('letterSpacing' in ctx)ctx.letterSpacing='0px';}
  function draw(ctx,text,width,height,c){
    ctx.save();ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);font(ctx);
    ctx.fillStyle='#e9e7df';const left=100,top=106,step=42;
    const count=Math.max(1,Math.floor((height-90-top)/step)+1);
    const rows=String(text).split('\n').slice(-count);
    rows.forEach((line,i)=>ctx.fillText(line,left,top+i*step));
    ctx.font='18px "Courier New", monospace';ctx.textAlign='center';ctx.fillStyle='#b0b0aa';
    ctx.fillText('IMPERIA WIRE / FICTIONAL ROLEPLAY TRANSMISSION',width/2,height-35);
    if(c.scanlines){ctx.fillStyle='rgba(0,0,0,0.12)';for(let y=0;y<height;y+=4)ctx.fillRect(0,y,width,1);}
    ctx.restore();
  }
  window.wireCrisis={settings,font,draw};sync();
})();
'''

def patch_video(s):
    def sub(pattern, replacement):
        nonlocal s
        s2,n=re.subn(pattern,lambda m:replacement,s,flags=re.M)
        if n!=1: raise ValueError(f'Expected exactly one video anchor, got {n}: {pattern[:95]}')
        s=s2
    if 'IW-054: export integrity' not in s or 'FINAL_HOLD_SECONDS = 5' not in s:
        raise ValueError('IW-054 recording integrity / 5-second hold not found; refusing to patch older renderer.')
    sub(r'\bconst WIDTH\s*=\s*1920;', TAG+'\n    let WIDTH = 1920;\n    let crisis = {enabled:false};')
    sub(r'function drawFrame\(ctx, text, complete\)\s*\{', '''function drawFrame(ctx, text, complete) {
        if (crisis.enabled) {
            window.wireCrisis.draw(ctx, text, WIDTH, HEIGHT, crisis);
            return;
        }''')
    sub(r'function drawCinematicCard\(ctx, outro\)\s*\{', '''function drawCinematicCard(ctx, outro) {
        if (crisis.enabled) {
            ctx.save(); ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, WIDTH, HEIGHT); ctx.restore();
            return;
        }''')
    sub(r'if \(active \|\| preparing\) return;', '''if (active || preparing) return;
        crisis = window.wireCrisis?.settings() || {enabled:false};
        WIDTH = crisis.enabled ? 1440 : 1920;''')
    sub(r'session\.soundtrackFile\s*=\s*document\.getElementById\(\s*"soundtrack-file"\s*\)\?\.files\[0\]\s*\|\|\s*null;', '''session.soundtrackFile = (crisis.enabled && !crisis.music) ? null : (
    document.getElementById("soundtrack-file")?.files[0] || null
);''')
    sub(r'window\.wireAppearance\.applyBodyTypography\(ctx, 30\);\s*const lines\s*=\s*wrapCanvasLines\(\s*ctx,\s*createTransmission\(\),\s*window\.wireAppearance\s*\.getPageLayout\("video"\)\.width\s*\);', '''if (crisis.enabled) window.wireCrisis.font(ctx);
            else window.wireAppearance.applyBodyTypography(ctx, 30);
            const lines = wrapCanvasLines(ctx, createTransmission(),
                crisis.enabled ? WIDTH - 200 : window.wireAppearance.getPageLayout("video").width);''')
    sub(r'const introTime\s*=\s*Number\(\s*document\.getElementById\("cinematic-intro"\)\?\.value\s*\?\?\s*0\s*\);', '''const introTime = crisis.enabled ? 0 : Number(
                document.getElementById("cinematic-intro")?.value ?? 0
            );''')
    sub(r'const outroTime\s*=\s*Number\(\s*document\.getElementById\("cinematic-outro"\)\?\.value\s*\?\?\s*0\s*\);', '''const outroTime = crisis.enabled ? 1 : Number(
                document.getElementById("cinematic-outro")?.value ?? 0
            );''')
    # Fade optional soundtrack out before the black screen using the same envelope.
    sub(r'const musicDuration\s*=\s*source\.loop\s*\?\s*totalTime\s*:\s*Math\.min\(\s*totalTime,\s*source\.buffer\.duration\s*-\s*soundtrackOffset\s*\);', '''const musicLimit = crisis.enabled ? totalTime - outroTime : totalTime;
    const musicDuration = source.loop ? musicLimit : Math.min(
        musicLimit, source.buffer.duration - soundtrackOffset
    );''')
    return s

def encode_like(old, text):
    if b'\r\n' in old: text=text.replace('\n','\r\n')
    return text.encode('utf-8-sig' if old.startswith(b'\xef\xbb\xbf') else 'utf-8')

def atomic(path,data):
    temp=None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
            temp=Path(f.name);f.write(data)
        os.replace(temp,path)
    finally:
        if temp: temp.unlink(missing_ok=True)

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--check',action='store_true');args=ap.parse_args()
    root=Path.cwd();html=root/'index.html';video=root/'js/video.js';module=root/'js/crisis-mode.js'
    if not html.is_file() or not video.is_file(): raise SystemExit('Run from Imperia Wire repository root. No files changed.')
    h0=html.read_bytes();v0=video.read_bytes();h=h0.decode('utf-8-sig').replace('\r\n','\n');v=v0.decode('utf-8-sig').replace('\r\n','\n')
    if TAG in v or 'crisis-mode.js' in h or module.exists():
        if TAG in v and h.count(MARKER)==1 and module.is_file() and module.read_text(encoding='utf-8')==JS:
            print('IW-023B.1 already installed. No files changed.');return
        raise SystemExit('Partial or modified crisis installation detected. No files changed.')
    try:
        if 'wireAppearance' not in h or not re.search(r'id=[\"\']output[\"\']',h):raise ValueError('Expected appearance system/output not found.')
        if not re.search(r'<script\b[^>]*src=[\"\'](?:\./)?js/video\.js[\"\']',h):raise ValueError('Video script reference not found.')
        closing=list(re.finditer(r'</body\s*>',h,re.I))
        if len(closing)!=1:raise ValueError('Expected one closing body tag.')
        p=closing[0].start();newh=h[:p]+MARKER+'\n'+h[p:];newv=patch_video(v)
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as td:
                for name,src in [('video.js',newv),('crisis-mode.js',JS)]:
                    f=Path(td)/name;f.write_text(src,encoding='utf-8');subprocess.run(['node','--check',str(f)],check=True)
    except (ValueError,subprocess.CalledProcessError) as e:raise SystemExit(f'Compatibility check failed: {e}\nNo files changed.')
    if args.check:print('Compatibility checks passed. No files changed.');return
    backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw023b-'));shutil.copy2(html,backup/'index.html');shutil.copy2(video,backup/'video.js')
    created=False
    try:
        with module.open('x',encoding='utf-8',newline='\n') as f:created=True;f.write(JS)
        atomic(video,encode_like(v0,newv));atomic(html,encode_like(h0,newh))
    except Exception:
        atomic(html,h0);atomic(video,v0)
        if created:module.unlink(missing_ok=True)
        raise
    print('IW-023B.1 installed: Cold War Crisis Mode (4:3 video).')
    print('Updated index.html and js/video.js; added js/crisis-mode.js.')
    print('Original files backed up at:',backup)
    print('Hard refresh localhost; select crisis mode, test a short export, then switch back to paper and test again.')

if __name__=='__main__':main()
