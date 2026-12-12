// ROTWORKS Software — IMPERIA WIRE / IW-023B.2
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const paper = document.querySelector('.paper'), output = $('output');
  const anchor = document.querySelector('label[for="agency"]') || $('agency');
  if (!paper || !output || !anchor || $('iw-crisis-mode')) return;
  const panel = document.createElement('div');
  panel.style.cssText = 'border:1px solid #35513b;padding:12px;margin:12px 0';
  panel.innerHTML = `<p style="font-weight:bold;margin-top:0">TRANSMISSION FORMAT // IW-024B</p>
    <label for="iw-crisis-mode">BROADCAST FORMAT</label>
    <select id="iw-crisis-mode"><option value="paper">TRADITIONAL PAPER TELEPRINTER</option><option value="crisis">COLD WAR CRISIS MODE (4:3)</option><option value="eam">FICTIONAL EMERGENCY ACTION MESSAGE (4:3)</option></select>
    <label><input id="iw-crisis-scan" type="checkbox" checked style="width:auto"> SUBTLE ANALOGUE SCANLINES</label>
    <label for="iw-crisis-intensity">ANALOGUE INTERFERENCE INTENSITY</label>
    <select id="iw-crisis-intensity"><option value="off">OFF — CLEAN SIGNAL</option><option value="subtle" selected>SUBTLE — STABLE SIGNAL</option><option value="moderate">MODERATE — DEGRADED SIGNAL</option><option value="severe">SEVERE — POOR RECEPTION</option></select>
    <label><input id="iw-crisis-noise" type="checkbox" checked style="width:auto"> ANALOGUE STATIC</label>
    <label><input id="iw-crisis-tracking" type="checkbox" checked style="width:auto"> HORIZONTAL TRACKING DRIFT</label>
    <label><input id="iw-crisis-glow" type="checkbox" checked style="width:auto"> CRT PHOSPHOR GLOW</label>
    <label><input id="iw-crisis-vignette" type="checkbox" checked style="width:auto"> CRT EDGE VIGNETTE</label>
    <label><input id="iw-crisis-drop" type="checkbox" style="width:auto"> SIMULATED BRIEF SIGNAL DROP</label>
    <p style="font-size:11px">IN CRISIS AND EAM BROADCASTS, SIGNAL DROP APPLIES A GENTLE FADE AFTER EIGHT SECONDS.</p>
    <label><input id="iw-crisis-music" type="checkbox" style="width:auto"> INCLUDE SELECTED SOUNDTRACK</label>
    <p style="font-size:11px" id="iw-crisis-status" role="status"></p>`;
  anchor.before(panel);
  const style = document.createElement('style');
  style.textContent = `
    .paper.iw-crisis-screen {position:relative!important;box-sizing:border-box!important;background:#000!important;background-image:none!important;color:#e9e7df!important;border:1px solid #3b403c!important;box-shadow:none!important;min-height:0!important;aspect-ratio:4/3;overflow:hidden;padding:5.8%!important;display:flex!important;flex-direction:column;justify-content:flex-start;}
    .paper.iw-crisis-screen::before,.paper.iw-crisis-screen::after {display:none!important;}
    .paper.iw-crisis-screen > :not(#output):not(.disclaimer):not(.iw-crisis-fx):not(.iw-crisis-security-header):not(.iw-eam-terminal) {display:none!important;}
    .paper:not(.iw-eam-screen) > .iw-eam-terminal {display:none!important;}
    .paper.iw-eam-screen > .iw-eam-terminal {display:block;position:absolute;inset:0;width:100%;height:100%;z-index:4;pointer-events:none;}
    .paper.iw-crisis-screen #output {color:#e9e7df!important;font-family:'Courier New',monospace!important;font-size:clamp(10px,1.35vw,18px)!important;line-height:1.32!important;letter-spacing:0!important;font-weight:normal!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important;overflow:hidden!important;min-height:0;flex:1;margin:0!important;padding:0!important;}
    .paper.iw-crisis-screen .disclaimer {color:#b0b0aa!important;background:transparent!important;border:0!important;font:10px 'Courier New',monospace!important;padding:8px 0 0!important;margin:0!important;text-align:center;}
    .paper.iw-crisis-screen.iw-crisis-scan::after {display:block!important;content:'';position:absolute!important;inset:0!important;width:auto!important;height:auto!important;pointer-events:none;background:repeating-linear-gradient(to bottom,transparent 0px,transparent 3px,rgba(0,0,0,var(--iw-scan,.12)) 4px)!important;z-index:2;}
    .paper:not(.iw-crisis-screen) > .iw-crisis-fx {display:none!important;}
    .paper.iw-crisis-screen > .iw-crisis-fx {display:block!important;position:absolute;inset:0;pointer-events:none;z-index:1;overflow:hidden;}
    .iw-crisis-fx > div {position:absolute;inset:0;pointer-events:none;}
    .paper.iw-crisis-screen #output {text-shadow:0 0 var(--iw-glow,0px) rgba(225,225,210,.65)!important;transform:translateX(var(--iw-drift,0px));opacity:var(--iw-reception,1);}
    .paper.iw-crisis-screen .disclaimer {position:relative;z-index:3;}
  `;
  document.head.append(style);
  const mode = $('iw-crisis-mode'), scan = $('iw-crisis-scan'), music = $('iw-crisis-music');
  const terminal = window.wireEamTerminal;
  terminal.install(mode);
  const screen = document.createElement('canvas');
  screen.className='iw-eam-terminal';
  screen.width=1440;screen.height=1080;
  // The underlying text, markings and disclaimer remain available to screen readers.
  screen.setAttribute('aria-hidden','true');
  paper.append(screen);
  const screenContext=screen.getContext('2d');
  let recordingTerminal=false;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const levels = Object.freeze({
    off:      {scan:0, noise:0,    drift:0,  glow:0, vignette:0,   fade:0},
    subtle:   {scan:.12,noise:.022,drift:3,  glow:2, vignette:.16, fade:.24},
    moderate: {scan:.19,noise:.05, drift:8,  glow:4, vignette:.29, fade:.38},
    severe:   {scan:.27,noise:.09, drift:16, glow:6, vignette:.43, fade:.52}
  });
  // IW-024B: crisis security overlay. No changes to paper stamps or message text.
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
    securityHeader.hidden=!usesCrisisScreen()||!marks.length;
  }
  // Legacy controls may update their stamp state in their own event listeners first.
  document.addEventListener('change',syncSecurity);
  document.addEventListener('input',syncSecurity);
  document.addEventListener('click',()=>queueMicrotask(syncSecurity));
  const securityStyle=document.createElement('style');
  securityStyle.textContent='.paper.iw-crisis-screen > .iw-crisis-security-header:not([hidden]){display:block!important}.paper:not(.iw-crisis-screen) > .iw-crisis-security-header,.iw-crisis-security-header[hidden]{display:none!important}';
  document.head.append(securityStyle);
  function usesCrisisScreen() {
    return mode.value==='crisis' || mode.value==='eam';
  }
  function settings() {
    const intensity = $('iw-crisis-intensity').value;
    return {enabled:usesCrisisScreen(),eam:mode.value==='eam',terminal:mode.value==='eam'?terminal.settings():null,
      scanlines:scan.checked,music:music.checked,markings:securityMarks(),
      intensity, noise:$('iw-crisis-noise').checked, tracking:$('iw-crisis-tracking').checked,
      glow:$('iw-crisis-glow').checked, vignette:$('iw-crisis-vignette').checked,
      drop:$('iw-crisis-drop').checked, reduced:motion.matches};
  }
  const overlay = document.createElement('div');
  overlay.className='iw-crisis-fx';overlay.setAttribute('aria-hidden','true');overlay.hidden=true;
  const grain=document.createElement('div'), edges=document.createElement('div');
  overlay.append(grain,edges);paper.append(overlay);
  // One reusable, deterministic noise tile. No external assets or audio changes.
  const tile=document.createElement('canvas');tile.width=128;tile.height=128;
  const tc=tile.getContext('2d');const pixels=tc.createImageData(128,128);
  let seed=0x19700314;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=(seed>>>31)?255:0;
    pixels.data[i]=v;pixels.data[i+1]=v;pixels.data[i+2]=v;pixels.data[i+3]=255;
  }
  tc.putImageData(pixels,0,0);grain.style.backgroundImage=`url(${tile.toDataURL()})`;
  const smooth=x=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a);};
  // Slow drift, never alternating bright frames. One optional 3.5s fade per transmission.
  function signal(c,seconds){
    const p=levels[c.intensity]||levels.subtle;
    const moving=!c.reduced;
    const drop=(c.drop&&moving)?smooth((seconds-8)/1.2)*smooth((11.5-seconds)/1.2):0;
    return {scan:c.scanlines?p.scan:0,noise:c.noise?p.noise:0,glow:c.glow?p.glow:0,
      vignette:c.vignette?p.vignette:0,
      drift:c.tracking&&moving?p.drift*Math.sin(seconds*1.3)*(.6+.4*Math.sin(seconds*.41)):0,
      reception:1-p.fade*drop, offset:moving?Math.floor(seconds*1.5)*13%128:0};
  }
  let previewStart=null, frame=null;
  function paintTerminal(now, config) {
    previewStart ??= now;
    config.elapsed=Math.max(0,(now-previewStart)/1000);
    draw(screenContext,output.textContent,screen.width,screen.height,config);
  }
  function requestTerminalFrame(){
    if(mode.value==='eam' && !recordingTerminal && frame===null)frame=requestAnimationFrame(previewTick);
  }
  function previewTick(now){
    frame=null;
    const c=settings();if(!c.enabled)return;
    if(c.eam){
      if(recordingTerminal)return;
      paintTerminal(now,c);
      if(!c.reduced && (c.intensity!=='off' || c.terminal.persistence || ['blink','slow'].includes(c.terminal.cursor)))requestTerminalFrame();
      return;
    }
    const f=signal(c,previewStart===null?0:Math.max(0,(now-previewStart)/1000));
    paper.style.setProperty('--iw-scan',f.scan);
    paper.style.setProperty('--iw-glow',`${f.glow*.45}px`);
    paper.style.setProperty('--iw-drift',`${f.drift*paper.clientWidth/1440}px`);
    paper.style.setProperty('--iw-reception',f.reception);
    grain.style.opacity=f.noise;grain.style.backgroundPosition=`${f.offset}px ${f.offset*3%128}px`;
    edges.style.background=`radial-gradient(ellipse at center,transparent 50%,rgba(0,0,0,${f.vignette}) 100%)`;
    if(!c.reduced && c.intensity!=='off')frame=requestAnimationFrame(previewTick);
  }
  function sync(){
    const c=settings();const on=c.enabled;syncSecurity();
    paper.classList.toggle('iw-crisis-screen',on);
    paper.classList.toggle('iw-eam-screen',c.eam);
    paper.classList.toggle('iw-crisis-scan',on&&!c.eam&&c.scanlines&&c.intensity!=='off');
    overlay.hidden=!on; // Author CSS explicitly hides the overlay in paper mode below.
    overlay.style.display=on?'block':'none';
    $('iw-crisis-status').textContent=c.eam?'4:3 terminal. PNG captures the visible screen, including the current cursor and afterglow.':on?'4:3 monochrome video; analogue effects applied to preview and video. Five-second hold and cut to black. PNG stays in paper format.':'Traditional paper and existing export settings retained.';
    if(frame!==null){cancelAnimationFrame(frame);frame=null;}
    if(on){output.scrollTop=output.scrollHeight;previewTick(performance.now());}
    else {previewStart=null;for(const name of ['--iw-scan','--iw-glow','--iw-drift','--iw-reception'])paper.style.removeProperty(name);}
  }
  ['iw-crisis-mode','iw-crisis-scan','iw-crisis-intensity','iw-crisis-noise','iw-crisis-tracking','iw-crisis-glow','iw-crisis-vignette','iw-crisis-drop'].forEach(id=>$(id).addEventListener('change',sync));
  motion.addEventListener?.('change',sync);
  document.addEventListener('input',requestTerminalFrame);
  document.addEventListener('change',requestTerminalFrame);
  document.addEventListener('wire-emblem-change',requestTerminalFrame);
  mode.addEventListener('change',()=>terminal.reset(screenContext));
  function startSignalClock(){previewStart=performance.now();terminal.reset(screenContext);}
  $('transmit')?.addEventListener('click',()=>{if(settings().enabled)startSignalClock();},true);
  $('record-video')?.addEventListener('click',()=>{if(settings().enabled)previewStart=performance.now();},true);
  new MutationObserver(()=>{if(usesCrisisScreen())output.scrollTop=output.scrollHeight;requestTerminalFrame();}).observe(output,{childList:true,characterData:true,subtree:true});
  function font(ctx){ctx.font='32px "Courier New", monospace';ctx.textAlign='left';ctx.textBaseline='alphabetic';if('letterSpacing' in ctx)ctx.letterSpacing='0px';}
  const clocks=new WeakMap(), patterns=new WeakMap();
  function draw(ctx,text,width,height,c){
    const now=performance.now();if(!clocks.has(c))clocks.set(c,now);
    // IW-023B.5: synchronized crisis timeline
    const elapsed=Number.isFinite(c.elapsed)?Math.max(0,c.elapsed):(now-clocks.get(c))/1000;
    const f=signal(c,elapsed);
    ctx.save();ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);font(ctx);
    // Security markings sit at y=48. Stack the emblem and scrolling text below them.
    const emblemBottom = c.terminal && window.wireEmblem?.draw(ctx, 0, width, 72,
      {alignTop:true, phosphorInk:c.terminal.ink});
    const top = emblemBottom ? emblemBottom + 42 : 106;
    ctx.fillStyle='#e9e7df';const left=100,step=42;
    const count=Math.max(1,Math.floor((height-90-top)/step)+1);
    const rows=String(text).split('\n').slice(-count);
    ctx.save();ctx.globalAlpha=f.reception;
    if(c.terminal){
      if(emblemBottom){
        ctx.beginPath();
        ctx.rect(0,emblemBottom+4,width,height-emblemBottom-4);
        ctx.clip();
      }
      terminal.drawBody(ctx,rows,left+f.drift,top,step,elapsed,c.terminal,c.reduced);
    }else{
      ctx.shadowBlur=f.glow;ctx.shadowColor='rgba(225,225,210,.65)';
      rows.forEach((line,i)=>ctx.fillText(line,left+f.drift,top+i*step));
    }
    ctx.restore();
    if(f.noise){
      if(!patterns.has(ctx))patterns.set(ctx,ctx.createPattern(tile,'repeat'));
      ctx.save();ctx.globalAlpha=f.noise;ctx.fillStyle=patterns.get(ctx);ctx.translate(f.offset,f.offset*3%128);
      ctx.fillRect(-128,-128,width+128,height+128);ctx.restore();
    }
    const scanStrength=c.terminal?.scan ?? f.scan;
    if(scanStrength){ctx.fillStyle=`rgba(0,0,0,${scanStrength})`;for(let y=0;y<height;y+=4)ctx.fillRect(0,y,width,1);}
    if(f.vignette){
      ctx.save();ctx.translate(width/2,height/2);ctx.scale(width/2,height/2);
      const g=ctx.createRadialGradient(0,0,.5,0,0,1.42);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,`rgba(0,0,0,${f.vignette})`);
      ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    // Keep markings visible even as rolling body text scrolls off screen.
    const markingText=(c.markings||[]).join(' / ');
    if(markingText){
      ctx.save();ctx.fillStyle=c.terminal?.ink ?? '#e9e7df';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='bold 26px "Courier New", monospace';
      ctx.fillText(markingText,width/2,48,width-200);ctx.restore();
    }
    // Keep the fictional roleplay identifier legible regardless of signal quality.
    ctx.font='18px "Courier New", monospace';ctx.textAlign='center';ctx.fillStyle=c.terminal?.ink ?? '#b0b0aa';
    ctx.fillText('IMPERIA WIRE / FICTIONAL ROLEPLAY TRANSMISSION',width/2,height-35);
    ctx.restore();
  }
  function terminalSnapshot(){
    if(!recordingTerminal)paintTerminal(performance.now(),settings());
    return screen;
  }
  function setTerminalRecording(active){
    recordingTerminal=active;
    terminal.reset(screenContext);
    if(!active)requestTerminalFrame();
    return screen;
  }
  window.wireCrisis={settings,font,draw,usesCrisisScreen,startSignalClock,terminalSnapshot,setTerminalRecording};sync();
})();
