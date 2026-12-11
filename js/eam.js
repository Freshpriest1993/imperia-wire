// EAM-001 — local fictional receiver playback and export.
(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const mode = $('iw-crisis-mode');
    const panel = document.createElement('div');
    panel.innerHTML = `
        <label for="iw-eam-scene">EAM RECEIVER ENVIRONMENT</label>
        <select id="iw-eam-scene">
            <option value="radio">RADIO DESK</option>
            <option value="room">COMMUNICATIONS ROOM</option>
            <option value="subsea">UNDERSEA LISTENING POST</option>
        </select>
        <p>Fictional Emergency Action Message. Enter your transmission below.
        Mechanical audio controls the receiver effects in playback and video.</p>
        <p id="iw-eam-status" role="status"></p>`;
    mode.after(panel);
    const selected = () => mode.value === 'eam';
    panel.hidden = !selected();
    const previousFormat = createTransmission;
    createTransmission = function () {
        const text = previousFormat();
        return selected() ? 'FICTIONAL EMERGENCY ACTION MESSAGE\n\n' + text : text;
    };

    // Cue times are seconds from the start of the same clock used for printing.
    const leadTime = 2.1;
    const releaseTime = 0.8;
    const scenes = {
        radio: {bed: 'crt_interference', signal: 'signal_beeps'},
        room: {bed: 'ventilation', signal: 'signal_beeps'},
        subsea: {bed: 'machinery_hum', signal: 'submarine_sonar'}
    };
    function cuePlan(printingSeconds, crisis) {
        const scene = scenes[$('iw-eam-scene').value];
        const printed = leadTime + printingSeconds;
        const cues = [
            {name: 'mechanical_switch', at: 0, gain: 0.22},
            {name: 'emergency_alarm', at: 0, gain: 0.32},
            {name: 'radio_static', at: 0, loopFor: printed, gain: 0.18},
            {name: scene.bed, at: 0, loopFor: printed, gain: 0.20},
            {name: 'radio_click', at: leadTime, gain: 0.25},
            {name: scene.signal, at: leadTime, gain: 0.18},
            {name: 'radio_squelch', at: printed, gain: 0.32}
        ];
        if (crisis.drop && !crisis.reduced && crisis.intensity !== 'off' && printed > 11.5) {
            cues.push({name: 'signal_interruption', at: 8, gain: 0.24},
                {name: 'signal_recovery', at: 11.5, gain: 0.24});
        }
        return {cues, end: printed + releaseTime};
    }

    const decoded = new Map();
    async function prepare(session) {
        const names = new Set(session.eamPlan.cues.map(cue => cue.name));
        await Promise.all(Array.from(names, async name => {
            if (decoded.has(name)) return;
            try {
                const response = await fetch('assets/audio/eam/' + name + '.wav');
                if (!response.ok) throw Error('HTTP ' + response.status);
                const buffer = await session.audioContext.decodeAudioData(await response.arrayBuffer());
                decoded.set(name, buffer);
            } catch (error) {
                throw Error('Cannot load ECAP-001 ' + name + '.wav (' + error.message + ').');
            }
        }));
    }
    function volume() {
        return audioEnabled() ? Number($('audio-volume').value) / 100 : 0;
    }
    function schedule(session, start) {
        const context = session.audioContext;
        const master = context.createGain();
        master.gain.value = volume();
        master.connect(context.destination);
        if (session.audioDestination) master.connect(session.audioDestination);
        session.eamMaster = master;
        for (const cue of session.eamPlan.cues) {
            const source = context.createBufferSource();
            source.buffer = decoded.get(cue.name);
            source.loop = Boolean(cue.loopFor);
            const gain = context.createGain();
            const when = start + cue.at;
            const duration = Math.min(cue.loopFor || source.buffer.duration, session.eamPlan.end - cue.at);
            const fade = Math.min(0.02, duration / 2);
            gain.gain.setValueAtTime(0, when);
            gain.gain.linearRampToValueAtTime(cue.gain, when + fade);
            gain.gain.setValueAtTime(cue.gain, when + duration - fade);
            gain.gain.linearRampToValueAtTime(0, when + duration);
            source.connect(gain);
            gain.connect(master);
            session.sources.push(source);
            source.start(when);
            source.stop(when + duration);
        }
    }

    let live = null;
    function stop() {
        if (!live) return;
        cancelAnimationFrame(live.frame);
        // Closing this preview's context also stops pending and looping sources.
        live.audioContext?.close().catch(() => {});
        live = null;
    }
    function screenText() {
        const ctx = document.createElement('canvas').getContext('2d');
        window.wireCrisis.font(ctx);
        const text = window.wireCrisisSequence.screenText(createTransmission());
        return wrapCanvasLines(ctx, text, 1240).join('\n');
    }
    function printDuration(delay) {
        return (audioEnabled() ? leadTime : 0) + Array.from(screenText()).length * delay / 1000;
    }
    async function transmit(delay) {
        const chars = Array.from(screenText());
        const printingSeconds = chars.length * delay / 1000;
        const session = {sources: []};
        live = session;
        const output = $('output');
        output.textContent = '';
        $('iw-eam-status').textContent = '';
        try {
            if (audioEnabled()) {
                session.audioContext = new AudioContext();
                session.eamPlan = cuePlan(printingSeconds, window.wireCrisis.settings());
                await session.audioContext.resume();
                if (live !== session) return;
                await prepare(session);
                if (live !== session) return;
            }
            const clock = () => session.audioContext?.currentTime ?? performance.now() / 1000;
            const start = clock();
            const lead = session.eamPlan ? leadTime : 0;
            window.wireCrisis.startSignalClock();
            if (session.eamPlan) schedule(session, start);
            let previous = -1;
            function tick() {
                const elapsed = clock() - start;
                const count = Math.min(chars.length, Math.floor(Math.max(0, elapsed - lead) * 1000 / delay));
                if (count !== previous) output.textContent = chars.slice(0, count).join('');
                previous = count;
                if (elapsed >= (session.eamPlan?.end ?? printingSeconds)) stop();
                else session.frame = requestAnimationFrame(tick);
            }
            tick();
        } catch (error) {
            if (live !== session) return;
            stop();
            output.textContent = screenText();
            $('iw-eam-status').textContent = 'Playback stopped. ' + error.message;
        }
    }
    mode.addEventListener('change', () => {
        const wasSelected = !panel.hidden;
        panel.hidden = !selected();
        if (selected() || wasSelected) {
            $('iw-eam-status').textContent = '';
            updatePreview();
        }
    });
    function updateVolume() {
        if (live?.eamMaster) live.eamMaster.gain.value = volume();
    }
    $('audio-enabled').addEventListener('change', updateVolume);
    $('audio-volume').addEventListener('input', updateVolume);
    $('iw-eam-scene').addEventListener('change', () => { if (live) updatePreview(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && live) stop(); });
    window.wireEam = {selected, leadTime, cuePlan, prepare, schedule, transmit, stop, printDuration, screenText};
})();
