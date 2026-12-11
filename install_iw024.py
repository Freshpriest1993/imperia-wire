#!/usr/bin/env python3
"""IW-024 — Advanced Video Export Settings. Run from IMPERIA WIRE repository root."""
import argparse
import os
from pathlib import Path
import re
import shutil
import tempfile
from datetime import datetime

JS = r'''// ROTWORKS Software — IMPERIA WIRE / IW-024
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const dimensions = (crisis, height, aspect) => {
        const mode = aspect === 'native' ? (crisis ? '4:3' : '16:9') : aspect;
        const sizes = {'16:9':[16,9], '4:3':[4,3], '1:1':[1,1], '9:16':[9,16]};
        const [w,h] = sizes[mode] || sizes['16:9'];
        // Portrait: the chosen resolution is the short edge, not the long edge.
        const even = n => Math.round(n/2)*2;
        return mode === '9:16' ? {width:height,height:even(height*h/w),aspect:mode} :
            {width:even(height*w/h),height,aspect:mode};
    };
    function rate(profile, seconds, audio) {
        const audioRate = audio ? 128000 : 0;
        const rates = {compact:900000,standard:1800000,high:3500000,maximum:6000000};
        let videoRate = rates[profile];
        if (profile === 'budget8' || profile === 'budget10') {
            const bytes = (profile === 'budget8' ? 8 : 10)*1024*1024;
            videoRate = Math.min(6000000,Math.floor((bytes*8*.85/Math.max(1,seconds)-audioRate)/1000)*1000);
            if (videoRate < 150000) throw new Error('Selected size target is too small for this duration. Shorten the transmission or choose a larger target.');
        }
        if (!Number.isFinite(videoRate)) throw new Error('Invalid export quality.');
        return {videoRate,audioRate,estimatedMiB:(videoRate+audioRate)*seconds/8/1048576};
    }
    function fit(sw,sh,dw,dh) {
        const scale=Math.min(dw/sw,dh/sh), width=sw*scale,height=sh*scale;
        return {x:(dw-width)/2,y:(dh-height)/2,width,height};
    }
    function settings(crisis) {
        const height=Number($('iw-export-resolution')?.value||1080);
        const fps=Number($('iw-export-fps')?.value||30);
        const aspect=$('iw-export-aspect')?.value||'native';
        const quality=$('iw-export-quality')?.value||'standard';
        if (![720,1080,1440].includes(height)||![24,30,60].includes(fps)||!['native','16:9','4:3','1:1','9:16'].includes(aspect)) throw new Error('Invalid export settings.');
        return {...dimensions(crisis,height,aspect),fps,quality};
    }
    function surface(source,config) {
        if(source.width===config.width && source.height===config.height) return {canvas:source,copy:()=>{}};
        const canvas=document.createElement('canvas');canvas.width=config.width;canvas.height=config.height;
        const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Cannot create export canvas.');
        const r=fit(source.width,source.height,canvas.width,canvas.height);
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        return {canvas,copy(){ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,r.x,r.y,r.width,r.height);}};
    }
    function report(config,seconds,audio) {
        const r=rate(config.quality,seconds,audio);
        const note=$('iw-export-status');
        if(note)note.textContent=`${config.width} × ${config.height} (${config.aspect}) • ${config.fps} FPS • ${Math.ceil(seconds)} sec • ${(r.videoRate/1000000).toFixed(2)} Mbps video • approx. ${r.estimatedMiB.toFixed(1)} MiB. Actual encoder size varies.`;
        return r;
    }
    window.wireVideoExport={dimensions,rate,fit,settings,surface,report};
    const anchor=$('record-video');
    if(!anchor||$('iw-export-panel'))return;
    const panel=document.createElement('div');panel.id='iw-export-panel';panel.style.cssText='border:1px solid #35513b;padding:12px;margin:12px 0';
    panel.innerHTML=`<p style="font-weight:bold;margin-top:0">ADVANCED VIDEO EXPORT // IW-024</p>
        <label for="iw-export-resolution">EXPORT RESOLUTION (SHORT EDGE FOR PORTRAIT)</label>
        <select id="iw-export-resolution"><option value="720">720 — HD</option><option value="1080" selected>1080 — FULL HD</option><option value="1440">1440 — HIGH RESOLUTION</option></select>
        <label for="iw-export-aspect">OUTPUT ASPECT RATIO</label>
        <select id="iw-export-aspect"><option value="native">NATIVE — PAPER 16:9 / CRISIS 4:3</option><option value="16:9">16:9 LANDSCAPE</option><option value="4:3">4:3 TELEVISION</option><option value="1:1">1:1 SQUARE</option><option value="9:16">9:16 PORTRAIT</option></select>
        <label for="iw-export-fps">TARGET FRAME RATE</label>
        <select id="iw-export-fps"><option value="24">24 FPS</option><option value="30" selected>30 FPS</option><option value="60">60 FPS (MORE DEMANDING)</option></select>
        <label for="iw-export-quality">VIDEO BITRATE / SIZE TARGET</label>
        <select id="iw-export-quality"><option value="compact">COMPACT — 0.9 MBPS</option><option value="standard" selected>STANDARD — 1.8 MBPS</option><option value="high">HIGH — 3.5 MBPS</option><option value="maximum">MAXIMUM — 6 MBPS</option><option value="budget8">SHARING TARGET — 8 MiB</option><option value="budget10">SHARING TARGET — 10 MiB</option></select>
        <button id="iw-export-estimate" type="button">ESTIMATE VIDEO DURATION &amp; SIZE</button>
        <p id="iw-export-status" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>
        <p style="font-size:11px">Non-native formats fit the complete original frame with black borders, not cropping. Resolution and frame rate are targets; actual file size and frame cadence depend on the browser. Size targets are not guaranteed upload limits.</p>`;
    anchor.before(panel);
    function refresh(){try{const c=settings($('iw-crisis-mode')?.value==='crisis');$('iw-export-status').textContent=`${c.width} × ${c.height} (${c.aspect}) • ${c.fps} FPS target. Click Estimate to check duration and approximate size.`;}catch(e){$('iw-export-status').textContent=e.message;}}
    document.addEventListener('change',e=>{if(['iw-export-resolution','iw-export-aspect','iw-export-fps','iw-export-quality','iw-crisis-mode'].includes(e.target?.id))refresh();});
    document.addEventListener('DOMContentLoaded',refresh,{once:true});
    refresh();
})();
'''

# A read-only preflight follows the same existing timing/layout rules as startRecording.
ESTIMATE = r'''    // IW-024: preflight without starting audio or recording.
    document.getElementById("iw-export-estimate")?.addEventListener("click", () => {
        if (active || preparing) return;
        try {
            const c = window.wireCrisis?.settings() || {enabled:false};
            const config = window.wireVideoExport.settings(c.enabled);
            const speed = document.getElementById("print-speed");
            let delay = speed ? Number(speed.value) : 25;
            if (!Number.isFinite(delay) || delay < 0) delay = 25;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) delay = 0;
            const ca = window.wireCrisisAudio?.settings(c) || {profile:'standard'};
            const mechanical = audioEnabled() && delay > 0 && ca.profile !== 'silent';
            const music = !(c.enabled && !c.music) && Boolean(document.getElementById("soundtrack-file")?.files[0]);
            const ctx = document.createElement("canvas").getContext("2d");
            if (c.enabled) window.wireCrisis.font(ctx);
            else window.wireAppearance.applyBodyTypography(ctx,30);
            const width = c.enabled ? 1240 : window.wireAppearance.getPageLayout("video").width;
            const chars = Array.from(wrapCanvasLines(ctx,createTransmission(),width).join("\n"));
            const bell = mechanical && ["FLASH","URGENT","PRIORITY"].includes(getValue("priority")) ? 3 : 0;
            const sequence = c.enabled ? window.wireCrisisSequence.build(t=>wrapCanvasLines(ctx,t,width),delay,bell) : null;
            const intro = c.enabled ? 0 : Number(document.getElementById("cinematic-intro")?.value ?? 0);
            const outro = c.enabled ? 1 : Number(document.getElementById("cinematic-outro")?.value ?? 0);
            const total = sequence ? sequence.end+outro : intro+bell+chars.length*delay/1000+FINAL_HOLD_SECONDS+outro;
            if (!Number.isFinite(total) || total>MAX_SECONDS) throw new Error("Recording exceeds 240 seconds. Choose a faster speed or shorten the bulletin.");
            window.wireVideoExport.report(config,total,mechanical||music);
        } catch(e) {document.getElementById("iw-export-status").textContent=e.message;}
    });

'''

MARKER='// IW-024: advanced video export integration'
TAG='<script src="js/video-export-settings.js"></script>'

def once(s,old,new):
    if s.count(old)!=1: raise ValueError('Unexpected video engine source: expected one occurrence of '+repr(old[:100]))
    return s.replace(old,new,1)

def patch(s):
    if MARKER in s: return s
    for required in ('IW-023B.5: synchronized crisis timeline','window.wireCrisisSequence.build','addWebMDuration','MAX_FRAME_GAP_MS','session.completed'):
        if required not in s: raise ValueError('Missing required prior feature: '+required)
    s=once(s,'        WIDTH = crisis.enabled ? 1440 : 1920;', '        WIDTH = crisis.enabled ? 1440 : 1920;\n        '+MARKER)
    # Settings are read inside existing try/catch, before recording preparation.
    s=once(s,'            const format = chooseFormat(withAudio);','            const exportConfig = window.wireVideoExport.settings(crisis.enabled);\n            const format = chooseFormat(withAudio);')
    s=once(s,'            // Stop normal transmission playback.', '            const exportRates = window.wireVideoExport.report(exportConfig,totalTime,withAudio);\n            const exportSurface = window.wireVideoExport.surface(canvas,exportConfig);\n\n            // Stop normal transmission playback.')
    s=once(s,'            let videoStream = canvas.captureStream(0);','            exportSurface.copy();\n            let videoStream = exportSurface.canvas.captureStream(0);')
    s=once(s,'                videoStream = canvas.captureStream(FPS);','                videoStream = exportSurface.canvas.captureStream(exportConfig.fps);')
    s=once(s,'            const captureFrame = () => videoTrack.requestFrame?.();','            const captureFrame = () => {exportSurface.copy(); videoTrack.requestFrame?.();};')
    s=once(s,'                videoBitsPerSecond: 1800000','                videoBitsPerSecond: exportRates.videoRate,\n                ...(withAudio ? {audioBitsPerSecond:exportRates.audioRate} : {})')
    s=once(s,'1000 / FPS - 1','1000 / exportConfig.fps - 1')
    s=once(s,'    button.addEventListener("click", () => {',ESTIMATE+'    button.addEventListener("click", () => {')
    return s

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');args=p.parse_args()
    root=Path.cwd(); html=root/'index.html';video=root/'js/video.js';module=root/'js/video-export-settings.js'
    if not all(x.is_file() for x in (html,video,root/'js/crisis-sequence.js',root/'js/crisis-audio.js')):p.exit(1,'ERROR: Run from the IW-023B.5 repository root. Required modules missing.\n')
    try:
        h=html.read_text(encoding='utf-8');v=video.read_text(encoding='utf-8');newv=patch(v)
        anchor=re.compile(r'<script\s+src=[\'\"]js/video\.js[\'\"]\s*>\s*</script>')
        hits=list(anchor.finditer(h))
        if len(hits)!=1:raise ValueError('Expected exactly one video.js script tag.')
        if TAG in h:
            if h.count(TAG)!=1 or h.index(TAG)>hits[0].start():raise ValueError('Existing export settings script tag is duplicated or out of order.')
            newh=h
        else:newh=h[:hits[0].start()]+TAG+'\n'+h[hits[0].start():]
        if module.exists() and module.read_text(encoding='utf-8')!=JS:raise ValueError('Existing export settings module differs; refusing to overwrite it.')
        if MARKER in v and (newh!=h or not module.exists()):raise ValueError('Partial prior installation; restore the original backup first.')
        if newh==h and newv==v and module.exists():print('IW-024 already installed. No changes.');return
        if args.check:print('IW-024 compatibility check passed. No files changed.');return
        backup=Path(tempfile.mkdtemp(prefix='imperia-wire-iw024-backup-'))
        originals={html:h,video:v}
        for f in originals:shutil.copy2(f,backup/f.name)
        print('Original files backed up to:',backup)
        staged={html:newh,video:newv,module:JS};done=[];temps=[]
        try:
            for path,content in staged.items():
                fd,name=tempfile.mkstemp(prefix='.iw024-',dir=path.parent);tmp=Path(name);temps.append(tmp)
                with os.fdopen(fd,'w',encoding='utf-8',newline='\n') as out:out.write(content)
                os.replace(tmp,path);done.append(path)
        except Exception:
            for path in reversed(done):
                if path in originals:shutil.copy2(backup/path.name,path)
                else:path.unlink(missing_ok=True)
            raise
        finally:
            for tmp in temps:tmp.unlink(missing_ok=True)
        print('IW-024 installed. Refresh localhost (Ctrl+F5). Test 720p first.')
    except (OSError,ValueError) as e:p.exit(1,'ERROR: '+str(e)+'\n')

if __name__=='__main__':main()
