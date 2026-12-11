// ROTWORKS Software — IMPERIA WIRE / IW-024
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
        const canvas=document.createElement('canvas');canvas.width=config.width;canvas.height=config.height;
        const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('Cannot create export canvas.');
        const r=fit(source.width,source.height,canvas.width,canvas.height);
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
        return {canvas,copy(){ctx.drawImage(source,r.x,r.y,r.width,r.height);}};
    }
    function report(config,seconds,audio) {
        const r=rate(config.quality,seconds,audio);
        const note=$('iw-export-status');
        if(note)note.textContent=`${config.width} × ${config.height} (${config.aspect}) • ${config.fps} FPS • ${Math.ceil(seconds)} sec • ${(r.videoRate/1000000).toFixed(2)} Mbps video • approx. ${r.estimatedMiB.toFixed(1)} MiB. Actual encoder size varies.`;
        return r;
    }
    // IW-024B: single-write capture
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
    window.wireVideoExport={dimensions,rate,fit,settings,surface,report,frameClock};
    const anchor=$('record-video');
    if(!anchor||$('iw-export-panel'))return;
    const panel=document.createElement('div');panel.id='iw-export-panel';panel.style.cssText='border:1px solid #35513b;padding:12px;margin:12px 0';
    panel.innerHTML=`<p style="font-weight:bold;margin-top:0">ADVANCED VIDEO EXPORT // IW-024B</p>
        <label for="iw-export-resolution">EXPORT RESOLUTION (SHORT EDGE FOR PORTRAIT)</label>
        <select id="iw-export-resolution"><option value="720">720 — HD</option><option value="1080" selected>1080 — FULL HD</option><option value="1440">1440 — HIGH RESOLUTION</option></select>
        <label for="iw-export-aspect">OUTPUT ASPECT RATIO</label>
        <select id="iw-export-aspect"><option value="native">NATIVE — PAPER 16:9 / CRISIS AND EAM 4:3</option><option value="16:9">16:9 LANDSCAPE</option><option value="4:3">4:3 TELEVISION</option><option value="1:1">1:1 SQUARE</option><option value="9:16">9:16 PORTRAIT</option></select>
        <label for="iw-export-fps">TARGET FRAME RATE</label>
        <select id="iw-export-fps"><option value="24">24 FPS</option><option value="30" selected>30 FPS</option><option value="60">60 FPS (MORE DEMANDING)</option></select>
        <label for="iw-export-quality">VIDEO BITRATE / SIZE TARGET</label>
        <select id="iw-export-quality"><option value="compact">COMPACT — 0.9 MBPS</option><option value="standard" selected>STANDARD — 1.8 MBPS</option><option value="high">HIGH — 3.5 MBPS</option><option value="maximum">MAXIMUM — 6 MBPS</option><option value="budget8">SHARING TARGET — 8 MiB</option><option value="budget10">SHARING TARGET — 10 MiB</option></select>
        <button id="iw-export-estimate" type="button">ESTIMATE VIDEO DURATION &amp; SIZE</button>
        <p id="iw-export-status" role="status" style="font-size:12px;overflow-wrap:anywhere"></p>
        <p style="font-size:11px">Non-native formats fit the complete original frame with black borders, not cropping. Resolution and frame rate are targets; actual file size and frame cadence depend on the browser. Size targets are not guaranteed upload limits.</p>`;
    anchor.before(panel);
    function refresh(){try{const c=settings(window.wireCrisis?.usesCrisisScreen());$('iw-export-status').textContent=`${c.width} × ${c.height} (${c.aspect}) • ${c.fps} FPS target. Click Estimate to check duration and approximate size.`;}catch(e){$('iw-export-status').textContent=e.message;}}
    document.addEventListener('change',e=>{if(['iw-export-resolution','iw-export-aspect','iw-export-fps','iw-export-quality','iw-crisis-mode'].includes(e.target?.id))refresh();});
    document.addEventListener('DOMContentLoaded',refresh,{once:true});
    refresh();
})();
