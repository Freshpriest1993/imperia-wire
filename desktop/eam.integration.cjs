// Run with npm run test:eam. Exercise the real desktop scheme and renderer in a temporary profile.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

if (!process.versions.electron) {
    const {spawnSync} = require('node:child_process');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'imperia-eam-test-'));
    try {
        const env = {...process.env, IW_TEST_PROFILE: profile};
        delete env.ELECTRON_RUN_AS_NODE;
        const result = spawnSync(require('electron'), [__filename], {env, stdio: 'inherit'});
        if (result.error) throw result.error;
        process.exitCode = result.status ?? 1;
    } finally {
        fs.rmSync(profile, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
    }
} else {
    const {app} = require('electron');
    app.setPath('appData', process.env.IW_TEST_PROFILE);
    app.setAppPath(path.join(__dirname, '..'));
    const timeout = setTimeout(() => { console.error('Desktop test timed out'); app.exit(1); }, 90000);
    app.once('browser-window-created', (_event, win) => {
        win.webContents.once('did-finish-load', async () => {
            try {
                const report = await win.webContents.executeJavaScript(
                    '(' + exerciseRenderer.toString() + ')(' + exerciseTerminal.toString() + ')', true);
                console.log(report.join('\n'));
                clearTimeout(timeout);
                app.exit(0);
            } catch (error) {
                console.error(error);
                app.exit(1);
            }
        });
    });
    require('./main.cjs');
}

async function exerciseRenderer(exerciseTerminal) {
    const $ = id => document.getElementById(id);
    const report = [];
    function check(condition, message) {
        if (!condition) throw Error(message);
        report.push('PASS ' + message);
    }
    function set(id, value) {
        const el = $(id);
        if (el.type === 'checkbox') el.checked = value;
        else el.value = value;
        el.dispatchEvent(new Event('input', {bubbles: true}));
        el.dispatchEvent(new Event('change', {bubbles: true}));
    }
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function until(predicate, description, limit = 6000) {
        const start = performance.now();
        while (!predicate()) {
            if (performance.now() - start > limit) {
                throw Error(description + ' timed out. ' + $('iw-project-status').textContent +
                    ' ' + $('video-status').textContent + ' ' + $('iw-eam-status').textContent);
            }
            await wait(40);
        }
    }

    // Inspect the exact bytes offered for download without opening native save dialogs.
    const files = new Map();
    HTMLAnchorElement.prototype.click = function () { files.set(this.download, this.href); };
    window.confirm = () => true;
    set('message', 'Lantern station reports clear skies.');
    set('headline', 'Evening report');
    set('print-speed', '10');
    set('audio-enabled', true);
    const paper = createTransmission();
    check(!wireCrisis.settings().enabled, 'Paper is the default');
    set('iw-crisis-mode', 'crisis');
    set('iw-sequence-composition', 'dispatches');
    $('iw-sequence-example').click();
    check(wireCrisisSequence.build(text => text.split('\n'), 10, 0).pages.length === 3,
        'Crisis Mode builds the existing three-dispatch example');
    set('iw-crisis-audio-profile', 'silent');
    set('iw-crisis-mode', 'eam');
    set('iw-eam-scene', 'subsea');
    check(createTransmission().endsWith(paper) && $('output').textContent.startsWith('FICTIONAL EMERGENCY ACTION MESSAGE'),
        'EAM displays the fictional heading and preserves the formatted primary message');
    check(!wireCrisisSequence.build(text => [text], 10, 0), 'Saved Crisis dispatches stay out of EAM playback');
    await exerciseTerminal(check, set, files, until);
    set('iw-crisis-drop', true);
    const referenced = new Set();
    for (const scene of ['radio', 'room', 'subsea']) {
        set('iw-eam-scene', scene);
        for (const cue of wireEam.cuePlan(20, {...wireCrisis.settings(), reduced: false}).cues) referenced.add(cue.name);
    }
    const manifest = await (await fetch('assets/audio/eam/manifest.json')).json();
    const decoder = new AudioContext();
    for (const name of referenced) {
        const filename = name + '.wav';
        const response = await fetch('assets/audio/eam/' + filename);
        const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
        check(Math.abs(buffer.duration - manifest.assets[filename].duration_seconds) < 0.001,
            'Desktop renderer decodes ' + filename);
    }
    check(referenced.size === Object.keys(manifest.assets).length, 'All installed cues are reachable');
    const fetchNormally = window.fetch;
    try {
        window.fetch = (url, ...options) => String(url).endsWith('/radio_squelch.wav')
            ? Promise.resolve(new Response(null, {status: 404})) : fetchNormally(url, ...options);
        $('transmit').click();
        await until(() => $('iw-eam-status').textContent.includes('radio_squelch.wav'), 'Missing cue feedback');
        check($('output').textContent === createTransmission(), 'Missing cue reports its filename and keeps the message');
    } finally {
        window.fetch = fetchNormally;
    }
    $('transmit').click();
    $('stop-transmission').click();
    await wait(250);
    check($('output').textContent === '', 'Stop cancels playback during audio preparation');
    $('transmit').click();
    await until(() => $('output').textContent.includes('FICTIONAL'), 'EAM live playback');
    $('stop-transmission').click();
    const partial = $('output').textContent;
    await wait(150);
    check($('output').textContent === partial && !$('iw-eam-status').textContent, 'Stop freezes the active transmission');

    // A wide, transparent emblem with two known colors lets us check the exported pixels.
    const emblem = document.createElement('canvas');
    emblem.width = 64; emblem.height = 32;
    const art = emblem.getContext('2d');
    art.fillStyle = '#0060ff'; art.fillRect(4, 4, 24, 24);
    art.fillStyle = '#fff'; art.fillRect(36, 4, 24, 24);
    const upload = new DataTransfer();
    upload.items.add(new File([await new Promise(resolve => emblem.toBlob(resolve))], 'fixture.png', {type:'image/png'}));
    set('iw-crisis-intensity', 'off');
    set('iw-eam-cursor', 'steady');
    set('iw-eam-persistence', false);
    set('iw-eam-scan', '0');
    set('emblem-size', '160');
    $('emblem-file').files = upload.files;
    $('emblem-file').dispatchEvent(new Event('change', {bubbles:true}));
    const liveScreen = document.querySelector('.iw-eam-terminal').getContext('2d');
    const pixel = (ctx, x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3)).join();
    await until(() => pixel(liveScreen, 670, 110) === '0,96,255', 'Original-color emblem on idle EAM screen');
    const originalEmblem = wireEmblem.snapshot();
    for (const [position, x] of [['left', 130], ['right', 1210], ['center', 670]]) {
        set('emblem-position', position);
        await until(() => pixel(liveScreen, x, 110) === '0,96,255', position + ' emblem alignment');
    }
    for (const style of ['color', 'mono']) {
        set('emblem-style', style);
        const color = style === 'color' ? '255,255,255' : '255,176,0';
        await until(() => pixel(liveScreen, 750, 110) === color, style + ' emblem preview');
        const name = 'imperia-wire-transmission.png';
        files.delete(name); $('download-png').click();
        await until(() => files.has(name), 'Emblem PNG');
        const image = await createImageBitmap(await (await fetch(files.get(name))).blob());
        const canvas = document.createElement('canvas');
        canvas.width = image.width; canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0); image.close();
        check(pixel(ctx, 750, 110) === color && pixel(ctx, 720, 110) === '0,0,0' &&
            (style !== 'color' || pixel(ctx, 670, 110) === '0,96,255'), style + ' emblem and transparency survive PNG export');
        const header = ctx.getImageData(90, 72, 520, 81).data;
        const firstLit = header.findIndex((v, i) => i % 4 !== 3 && v > 0);
        check(firstLit < 0, 'Transmission text clears the emblem band' + (firstLit < 0 ? '' :
            ' (lit pixel at ' + (90 + Math.floor(firstLit / 4) % 520) + ', ' +
            (72 + Math.floor(firstLit / (4 * 520))) + ', channel value ' + header[firstLit] + ')'));
    }
    set('emblem-enabled', false);
    await until(() => pixel(liveScreen, 750, 110) === '0,0,0', 'Disabled emblem clears the screen');
    set('emblem-enabled', true);
    set('iw-eam-cursor', 'slow'); set('iw-eam-persistence', true); set('iw-eam-scan', '60');
    set('iw-project-name', 'Receiver');
    $('iw-project-save').click();
    await until(() => files.has('Receiver.iw-project.json'), 'Project save');
    const project = await (await fetch(files.get('Receiver.iw-project.json'))).json();
    async function load(projectData) {
        const transfer = new DataTransfer();
        transfer.items.add(new File([JSON.stringify(projectData)], 'test.json'));
        $('iw-project-file').files = transfer.files;
        $('iw-project-load').click();
        await until(() => !$('iw-project-load').disabled, 'Project load');
        check($('iw-project-status').textContent.startsWith('PROJECT LOADED'), 'Project file loads');
    }
    set('iw-crisis-mode', 'paper');
    $('remove-emblem').click();
    set('emblem-style', 'color');
    set('iw-eam-scene', 'radio');
    for (const [id, value] of Object.entries(wireEamTerminal.defaults)) set(id, value);
    await load(project);
    check(wireEmblem.active() && wireEmblem.snapshot() === originalEmblem &&
        $('emblem-style').value === 'mono' && $('emblem-size').value === '160',
        'Project restores original artwork and phosphor style from existing emblem fields');
    check(wireEam.selected() && $('iw-eam-scene').value === 'subsea' && $('message').value.includes('Lantern'),
        'Project round trip restores mode, receiver environment and message');
    const restored = wireCrisis.settings().terminal;
    check(restored.ink === '#FFB000' && restored.cursor === 'slow' && restored.persistence &&
        $('iw-eam-glow').value === '72' && $('iw-eam-scan').value === '60',
        'Project round trip restores all five terminal settings');
    set('iw-export-resolution', '720');
    set('iw-export-fps', '24');
    $('iw-export-estimate').click();
    check($('iw-export-status').textContent.includes('960 × 720'), 'EAM estimate uses native 4:3');
    $('record-video').click();
    await until(() => $('record-video').textContent === 'CANCEL RECORDING', 'Start cancellable recording');
    $('record-video').click();
    await until(() => !$('iw-crisis-mode').disabled, 'Cancel recording');
    check(!files.has('imperia-wire-transmission.webm') && $('video-status').textContent.includes('cancelled'),
        'Cancelled EAM recording releases controls and discards partial video');
    async function record(width, expectAudio) {
        const name = 'imperia-wire-transmission.webm';
        files.delete(name);
        $('record-video').click();
        await until(() => files.has(name), 'Video export', 22000);
        const video = document.createElement('video');
        video.src = files.get(name);
        await until(() => video.readyState >= 2, 'First decoded video frame');
        check(video.videoWidth === width && video.videoHeight === 720 && video.duration >= 4.9,
            'Exported ' + $('iw-crisis-mode').value + ' WebM metadata: ' + video.videoWidth + ' × ' +
            video.videoHeight + ', ' + video.duration.toFixed(2) + ' sec (expected ' + width + ' × 720)');
        if (wireEam.selected()) {
            video.currentTime = video.duration / 2;
            await until(() => !video.seeking && video.readyState >= 2, 'Decoded terminal video frame');
            const sample = document.createElement('canvas');
            sample.width = width; sample.height = 720;
            const ctx = sample.getContext('2d');
            ctx.drawImage(video, 0, 0);
            const rgb = $('iw-eam-color').value.slice(1).match(/../g).map(hex => parseInt(hex, 16));
            const hue = rgb.map(v => v / Math.max(...rgb));
            const pixels = ctx.getImageData(55, 150, 800, 345).data;
            const originalColor = $('emblem-style').value === 'color';
            const emblemPixel = ctx.getImageData(originalColor ? 447 : 500, 73, 1, 1).data;
            const expected = originalColor ? [0,96,255] : rgb;
            check(expected.every((v, ch) => Math.abs(emblemPixel[ch] - v) < 45),
                'Decoded video includes the ' + (originalColor ? 'original-color' : 'phosphor') + ' emblem');
            let matches = 0;
            // Scaling and lossy video encoding dim thin glyphs. Compare the proportions
            // of the three color channels on bright pixels; PNGs are tested exactly.
            for (let i = 0; i < pixels.length; i += 4) {
                const peak = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
                if (peak >= 120 && hue.every((v, ch) => Math.abs(pixels[i + ch] / peak - v) < 0.18)) matches++;
            }
            check(matches > 50, 'Decoded video body contains the selected ' + $('iw-eam-color').value +
                ' phosphor (' + matches + ' bright matching pixels at ' + video.currentTime.toFixed(2) + 's)');
        }
        const bytes = await (await fetch(video.src)).arrayBuffer();
        if (expectAudio) {
            const audio = await decoder.decodeAudioData(bytes);
            check(audio.getChannelData(0).some(sample => Math.abs(sample) > 0.01),
                'Recorded WebM contains audible samples');
        } else {
            let decodeError;
            try { await decoder.decodeAudioData(bytes); } catch (error) { decodeError = error; }
            check(decodeError?.name === 'EncodingError', 'Silent video has no decodable audio stream');
        }
        video.removeAttribute('src');
        video.load();
    }
    await record(960, true);
    set('audio-enabled', false);
    set('print-speed', '0');
    set('iw-eam-color', '#FF3333');
    set('emblem-style', 'color');
    await record(960, false);
    const soundtrack = new DataTransfer();
    const wav = await (await fetch('assets/audio/eam/radio_static.wav')).blob();
    soundtrack.items.add(new File([wav], 'test-soundtrack.wav', {type: 'audio/wav'}));
    $('soundtrack-file').files = soundtrack.files;
    $('soundtrack-file').dispatchEvent(new Event('change', {bubbles: true}));
    await until(() => $('soundtrack-status').textContent.startsWith('SOUNDTRACK LOADED'), 'Soundtrack import');
    set('iw-crisis-music', true);
    set('iw-eam-color', '#D4D4D4');
    await record(960, true);
    const legacy = structuredClone(project);
    for (const id of Object.keys(wireEamTerminal.defaults)) delete legacy.settings[id];
    legacy.settings['iw-crisis-glow'] = false;
    legacy.settings['iw-crisis-scan'] = false;
    await load(legacy);
    check($('iw-eam-color').value === '#33FF66' && $('iw-eam-glow').value === '0' &&
        $('iw-eam-scan').value === '0' && !$('iw-eam-persistence').checked && $('iw-eam-cursor').value === 'blink',
        'EAM-001 projects receive the green profile and retain their disabled CRT switches');
    set('iw-export-resolution', '720');
    set('print-speed', '0');
    await record(960, false);
    delete legacy.settings['iw-crisis-mode'];
    delete legacy.settings['iw-eam-scene'];
    await load(legacy);
    check($('iw-crisis-mode').value === 'paper' && $('iw-eam-scene').value === 'radio' &&
        createTransmission() === paper, 'Pre-EAM project restores the original paper transmission');
    check($('iw-export-resolution').value === legacy.settings['iw-export-resolution'], 'Project restores saved export resolution');
    set('iw-export-resolution', '720');
    set('iw-export-fps', '24');
    set('print-speed', '0');
    await record(1280, false);
    set('iw-crisis-mode', 'crisis');
    set('iw-sequence-composition', 'primary');
    await record(960, false);
    for (const mode of ['crisis', 'paper']) {
        set('iw-crisis-mode', mode);
        const name = 'imperia-wire-transmission.png';
        files.delete(name);
        $('download-png').click();
        await until(() => files.has(name), mode + ' PNG');
        const image = await createImageBitmap(await (await fetch(files.get(name))).blob());
        check(image.width === 1600, mode + ' keeps the original paper PNG');
        image.close();
    }
    for (const format of $('transmission-format').options) {
        set('transmission-format', format.value);
        const original = createTransmission();
        set('iw-crisis-mode', 'eam');
        set('iw-crisis-mode', 'paper');
        check(createTransmission() === original, 'EAM preserves ' + format.value + ' transmission formatting');
    }
    await decoder.close();
    return report;
}

async function exerciseTerminal(check, set, files, until) {
    const $ = id => document.getElementById(id);
    const screen = document.querySelector('.iw-eam-terminal');
    const live = screen.getContext('2d');
    check(screen.getBoundingClientRect().width > 0 && $('iw-eam-color').value === '#33FF66', 'Visible terminal defaults to Phosphor Green');
    set('iw-crisis-intensity', 'off');
    set('iw-eam-glow', '0');
    set('iw-eam-scan', '0');
    set('iw-eam-cursor', 'steady');
    for (const hex of ['#33FF66', '#FFB000', '#FF3333', '#D4D4D4']) {
        set('iw-eam-color', hex);
        const rgb = hex.slice(1).match(/../g).map(value => parseInt(value, 16));
        function hasInk(ctx) {
            const pixels = ctx.getImageData(100, 80, 620, 28).data;
            for (let i = 0; i < pixels.length; i += 4) {
                if (rgb.every((v, channel) => pixels[i + channel] === v)) return true;
            }
            return false;
        }
        await until(() => hasInk(live), 'Live phosphor ' + hex);
        const name = 'imperia-wire-transmission.png';
        files.delete(name);
        $('download-png').click();
        await until(() => files.has(name), 'Terminal PNG');
        const image = await createImageBitmap(await (await fetch(files.get(name))).blob());
        const canvas = document.createElement('canvas');
        canvas.width = image.width; canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0); image.close();
        const corner = ctx.getImageData(0, 0, 1, 1).data;
        check(canvas.width === 1440 && canvas.height === 1080 && hasInk(ctx) && corner.join() === '0,0,0,255',
            'Live preview and decoded 4:3 PNG show ' + hex + ' on black');
    }

    // Fixed clock samples avoid depending on how fast the test machine schedules frames.
    const sample = document.createElement('canvas');
    sample.width = 1440; sample.height = 1080;
    const ctx = sample.getContext('2d', {willReadFrequently:true});
    const config = wireCrisis.settings();
    config.reduced = false;
    Object.assign(config.terminal, {ink:'#33FF66', cursor:'blink', glow:0, scan:0, persistence:false});
    const paint = elapsed => {config.elapsed=elapsed; wireCrisis.draw(ctx, '', 1440, 1080, config);};
    const green = (x, y) => ctx.getImageData(x, y, 1, 1).data[1];
    paint(0.4); const lit = green(108, 90);
    paint(0.55);
    check(lit === 255 && green(108, 90) === 0, 'Block cursor blinks on and off');
    config.terminal.persistence = true;
    paint(0.4); paint(0.55); const afterglow = green(108, 90);
    paint(0.8); const faded = green(108, 90);
    paint(0.99);
    check(afterglow > faded && faded > 0 && green(108, 90) === 0, 'Phosphor persistence leaves a fading trail that expires');
    config.reduced = true; paint(0.55);
    check(green(108, 90) === 255 && green(97, 90) === 0, 'Reduced motion keeps the cursor steady');
    config.terminal.glow = 16; paint(0.55);
    check(green(97, 90) > 0, 'Glow adds light outside the glyph');
    config.terminal.scan = 0.6; paint(0.55);
    check(green(108, 88) < green(108, 89), 'CRT scanlines darken every fourth row');
    set('iw-crisis-intensity', 'subtle');
    set('iw-eam-color', '#FFB000');
    set('iw-eam-glow', '72');
    set('iw-eam-scan', '60');
    set('iw-eam-cursor', 'slow');
    set('iw-eam-persistence', true);
}
