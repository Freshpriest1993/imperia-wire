// ROTWORKS Software — IMPERIA WIRE / IW-023B.1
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
