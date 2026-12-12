// EAM-002 phosphor controls and drawing. Crisis Mode supplies the screen layout and clock.
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const profiles = {
        '#33FF66': 'Phosphor Green',
        '#FFB000': 'Naval Amber',
        '#FF3333': 'Emergency Red',
        '#D4D4D4': 'Monochrome White'
    };
    const defaults = {
        'iw-eam-color': '#33FF66', 'iw-eam-glow': '40', 'iw-eam-scan': '35',
        'iw-eam-cursor': 'blink', 'iw-eam-persistence': false
    };

    function install(mode) {
        const panel = document.createElement('fieldset');
        panel.hidden = true;
        panel.innerHTML = `<legend>Military terminal display</legend>
            <label for="iw-eam-color">Phosphor color</label>
            <select id="iw-eam-color"></select>
            <label for="iw-eam-glow">Phosphor glow <output for="iw-eam-glow"></output></label>
            <input type="range" id="iw-eam-glow" min="0" max="100">
            <label for="iw-eam-scan">CRT scanline strength <output for="iw-eam-scan"></output></label>
            <input type="range" id="iw-eam-scan" min="0" max="100">
            <label for="iw-eam-cursor">Block cursor</label>
            <select id="iw-eam-cursor"><option value="blink">Blink</option><option value="slow">Slow blink</option>
                <option value="steady">Steady</option><option value="off">Off</option></select>
            <label><input type="checkbox" id="iw-eam-persistence" style="width:auto"> Phosphor persistence (fading afterglow)</label>`;
        mode.after(panel);
        for (const [hex, name] of Object.entries(profiles)) $('iw-eam-color').add(new Option(name, hex));
        for (const [id, value] of Object.entries(defaults)) {
            if (typeof value === 'boolean') $(id).checked = value;
            else $(id).value = value;
        }
        function showLevels() {
            for (const level of panel.querySelectorAll('output')) level.value = $(level.htmlFor.value).value + '%';
        }
        panel.addEventListener('input', showLevels);
        showLevels();
        function sync() {
            panel.hidden = mode.value !== 'eam';
            $('emblem-style').querySelector('option[value="mono"]').textContent =
                panel.hidden ? 'ARCHIVAL MONOCHROME' : 'TERMINAL PHOSPHOR';
            for (const id of ['iw-crisis-scan', 'iw-crisis-glow']) $(id).closest('label').hidden = !panel.hidden;
        }
        mode.addEventListener('change', sync);
        sync();
    }

    function settings() {
        return {
            ink: $('iw-eam-color').value, glow: Number($('iw-eam-glow').value) * 0.16,
            scan: Number($('iw-eam-scan').value) * 0.006, cursor: $('iw-eam-cursor').value,
            persistence: $('iw-eam-persistence').checked
        };
    }

    // Keep only recently extinguished marks, separately for each drawing surface.
    // Age is measured in seconds so a 24 fps export decays at the same rate as the preview.
    const histories = new WeakMap();
    const lifetime = 0.42;
    function drawBody(ctx, rows, left, top, step, elapsed, terminal, reduced) {
        ctx.fillStyle = terminal.ink;
        const period = terminal.cursor === 'slow' ? 1.6 : 1;
        const cursorOn = terminal.cursor !== 'off' &&
            (reduced || terminal.cursor === 'steady' || elapsed % period < period / 2);
        const last = rows.length - 1;
        const cursorX = left + ctx.measureText(rows[last]).width;
        const cursorY = top + last * step - 25;
        if (terminal.persistence && !reduced) {
            let history = histories.get(ctx);
            if (!history || history.top !== top || history.ink !== terminal.ink || elapsed < history.time || elapsed - history.time > lifetime) {
                history = {ink: terminal.ink, top, ghosts: []};
            }
            if (history.rows) {
                history.rows.forEach((line, i) => {
                    if (line && !rows[i]?.startsWith(line)) {
                        history.ghosts.push({text: line, x: history.left, y: top + i * step, at: elapsed});
                    }
                });
                if (history.cursorOn && (!cursorOn || history.cursorY !== cursorY || Math.abs(history.cursorX - cursorX) > 2)) {
                    history.ghosts.push({x: history.cursorX, y: history.cursorY, at: elapsed});
                }
            }
            history.ghosts = history.ghosts.filter(mark => elapsed - mark.at < lifetime);
            ctx.save();
            const reception = ctx.globalAlpha;
            for (const mark of history.ghosts) {
                ctx.globalAlpha = reception * 0.32 * (1 - (elapsed - mark.at) / lifetime) ** 2;
                if (mark.text) ctx.fillText(mark.text, mark.x, mark.y);
                else ctx.fillRect(mark.x, mark.y, 18, 29);
            }
            ctx.restore();
            Object.assign(history, {rows, left, cursorOn, cursorX, cursorY, time: elapsed});
            histories.set(ctx, history);
        } else histories.delete(ctx);

        ctx.shadowColor = terminal.ink;
        ctx.shadowBlur = terminal.glow;
        rows.forEach((line, i) => ctx.fillText(line, left, top + i * step));
        if (cursorOn) ctx.fillRect(cursorX, cursorY, 18, 29);
    }

    window.wireEamTerminal = {defaults, install, settings, drawBody, reset: ctx => histories.delete(ctx)};
})();
